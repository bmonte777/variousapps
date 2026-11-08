<?php
if ( ! defined( 'ABSPATH' ) ) { exit; }
add_action( 'init', function () {
	register_post_type( 'vt_enquiry', array( 'label' => 'Enquiries', 'public' => false, 'show_ui' => true, 'menu_icon' => 'dashicons-email', 'supports' => array( 'title', 'editor' ), 'capability_type' => 'post', 'capabilities' => array( 'create_posts' => 'do_not_allow' ), 'map_meta_cap' => true ) );
} );
function vt_form_flash() {
	if ( empty( $_GET['vt'] ) ) { return ''; }
	$ok = 'sent' === $_GET['vt'];
	$pt = 'pt' === vt_lang();
	$m = $ok ? ( $pt ? 'Obrigado. Recebemos o seu pedido e respondemos num dia útil.' : 'Thank you. We have your request and will reply within one working day.' ) : ( $pt ? 'Não foi possível enviar. Verifique os campos e tente de novo.' : 'That did not go through. Please check the fields and try again.' );
	return '<div class="notice" role="status">' . esc_html( $m ) . '</div>';
}
function vt_field( $id, $label, $type = 'text', $req = true ) {
	return '<div><label for="' . esc_attr( $id ) . '">' . esc_html( $label ) . ( $req ? ' *' : '' ) . '</label><input id="' . esc_attr( $id ) . '" name="' . esc_attr( $id ) . '" type="' . esc_attr( $type ) . '"' . ( $req ? ' required' : '' ) . ' autocomplete="' . ( 'vt_email' === $id ? 'email' : ( 'vt_name' === $id ? 'name' : ( 'vt_phone' === $id ? 'tel' : 'off' ) ) ) . '"></div>';
}
function vt_form( $kind ) {
	$pt = 'pt' === vt_lang();
	$h = vt_form_flash() . '<form class="form" method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
	$h .= '<input type="hidden" name="action" value="vt_form"><input type="hidden" name="vt_kind" value="' . esc_attr( $kind ) . '"><input type="hidden" name="vt_back" value="' . esc_url( get_permalink() ) . '">';
	$h .= wp_nonce_field( 'vt_form', 'vt_nonce', false, false );
	$h .= '<div class="hp" aria-hidden="true"><label for="vt_site">Website</label><input id="vt_site" name="vt_site" tabindex="-1" autocomplete="off"></div>';
	$h .= '<div class="two">' . vt_field( 'vt_name', $pt ? 'Nome' : 'Name' ) . vt_field( 'vt_email', 'Email', 'email' ) . '</div>';
	if ( 'quote' === $kind ) {
		$opts = $pt ? array( 'Lavagem de fachada', 'Lavagem de vidros', 'Lavagem de telhado', 'Limpeza de painéis solares', 'Inspeção de telhado ou fachada', 'Termografia solar', 'Inspeção de ativos', 'Levantamento aéreo', 'Outro' ) : array( 'Facade wash', 'Glass wash', 'Roof wash', 'Solar panel cleaning', 'Roof or facade inspection', 'Solar thermography', 'Asset inspection', 'Aerial survey', 'Other' );
		$h .= '<div class="two">' . vt_field( 'vt_phone', $pt ? 'Telefone' : 'Phone', 'tel', false ) . '<div><label for="vt_service">' . ( $pt ? 'Serviço' : 'Service' ) . ' *</label><select id="vt_service" name="vt_service" required>';
		foreach ( $opts as $o ) { $h .= '<option>' . esc_html( $o ) . '</option>'; }
		$h .= '</select></div></div>';
		$h .= '<div class="two">' . vt_field( 'vt_site_addr', $pt ? 'Local da obra' : 'Site location' ) . vt_field( 'vt_size', $pt ? 'Dimensão aproximada (m², kWp ou ha)' : 'Approximate size (m², kWp or ha)', 'text', false ) . '</div>';
	}
	$h .= '<div><label for="vt_msg">' . ( $pt ? 'Mensagem' : 'Message' ) . ( 'contact' === $kind ? ' *' : '' ) . '</label><textarea id="vt_msg" name="vt_msg" rows="5"' . ( 'contact' === $kind ? ' required' : '' ) . '></textarea></div>';
	$h .= '<label class="chk"><input type="checkbox" name="vt_ok" value="1" required> <span>' . ( $pt ? 'Autorizo a utilização destes dados para responder ao meu pedido.' : 'I agree to my details being used to answer this request.' ) . '</span></label>';
	$h .= '<div><button class="btn grad" type="submit">' . ( 'quote' === $kind ? ( $pt ? 'Pedir orçamento' : 'Request a quote' ) : ( $pt ? 'Enviar mensagem' : 'Send message' ) ) . '</button></div></form>';
	return $h;
}
add_shortcode( 'vt_quote', function () { return vt_form( 'quote' ); } );
add_shortcode( 'vt_contact', function () { return vt_form( 'contact' ); } );
function vt_handle_form() {
	$back = isset( $_POST['vt_back'] ) ? esc_url_raw( wp_unslash( $_POST['vt_back'] ) ) : home_url( '/' );
	$fail = add_query_arg( 'vt', 'err', $back );
	if ( ! empty( $_POST['vt_site'] ) || ! isset( $_POST['vt_nonce'] ) || ! wp_verify_nonce( $_POST['vt_nonce'], 'vt_form' ) || empty( $_POST['vt_ok'] ) ) { wp_safe_redirect( $fail ); exit; }
	$name = sanitize_text_field( wp_unslash( $_POST['vt_name'] ?? '' ) );
	$email = sanitize_email( wp_unslash( $_POST['vt_email'] ?? '' ) );
	if ( ! $name || ! is_email( $email ) ) { wp_safe_redirect( $fail ); exit; }
	$ip = md5( $_SERVER['REMOTE_ADDR'] ?? '' );
	$n = (int) get_transient( 'vt_f_' . $ip );
	if ( $n >= 10 ) { wp_safe_redirect( $fail ); exit; }
	set_transient( 'vt_f_' . $ip, $n + 1, HOUR_IN_SECONDS );
	$kind = sanitize_key( $_POST['vt_kind'] ?? 'contact' );
	$rows = array( 'Name' => $name, 'Email' => $email );
	foreach ( array( 'vt_phone' => 'Phone', 'vt_service' => 'Service', 'vt_site_addr' => 'Site', 'vt_size' => 'Size' ) as $k => $l ) {
		if ( ! empty( $_POST[ $k ] ) ) { $rows[ $l ] = sanitize_text_field( wp_unslash( $_POST[ $k ] ) ); }
	}
	$msg = sanitize_textarea_field( wp_unslash( $_POST['vt_msg'] ?? '' ) );
	$body = '';
	foreach ( $rows as $l => $v ) { $body .= $l . ': ' . $v . "\n"; }
	$body .= "\n" . $msg;
	wp_insert_post( array( 'post_type' => 'vt_enquiry', 'post_status' => 'private', 'post_title' => ucfirst( $kind ) . ': ' . $name, 'post_content' => $body ) );
	wp_mail( get_option( 'admin_email' ), '[Website] ' . ucfirst( $kind ) . ' from ' . $name, $body, array( 'Reply-To: ' . $email ) );
	wp_safe_redirect( add_query_arg( 'vt', 'sent', $back ) );
	exit;
}
add_action( 'admin_post_vt_form', 'vt_handle_form' );
add_action( 'admin_post_nopriv_vt_form', 'vt_handle_form' );
