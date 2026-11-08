<?php
if ( ! defined( 'ABSPATH' ) ) { exit; }
function vt_apply_settings() {
	$b = vt_brand();
	update_option( 'blogname', $b['name'] );
	update_option( 'blogdescription', $b['tagline_en'] );
	update_option( 'permalink_structure', '/%postname%/' );
	update_option( 'default_comment_status', 'closed' );
	$home = get_page_by_path( 'home' );
	if ( $home ) { update_option( 'show_on_front', 'page' ); update_option( 'page_on_front', $home->ID ); }
	global $wp_rewrite;
	$wp_rewrite->set_permalink_structure( '/%postname%/' );
	flush_rewrite_rules();
	return (bool) $home;
}
add_action( 'import_end', 'vt_apply_settings' );
add_action( 'after_switch_theme', function () { update_option( 'permalink_structure', '/%postname%/' ); flush_rewrite_rules(); } );
add_action( 'admin_menu', function () {
	add_theme_page( 'Vectrotor Setup', 'Vectrotor Setup', 'manage_options', 'vectrotor-setup', 'vt_setup_page' );
} );
function vt_setup_page() {
	$done = false;
	if ( isset( $_POST['vt_apply'] ) && check_admin_referer( 'vt_apply' ) ) { $done = vt_apply_settings(); }
	echo '<div class="wrap"><h1>Vectrotor Setup</h1>';
	if ( isset( $_POST['vt_apply'] ) ) { echo '<div class="notice notice-' . ( $done ? 'success' : 'warning' ) . '"><p>' . ( $done ? 'Done. The Home page, permalinks and site name are set.' : 'Settings saved, but the Home page was not found. Import the demo content first.' ) . '</p></div>'; }
	echo '<p>Run this once after importing the demo content. It sets the Home page, the permalink structure and the site name.</p><form method="post">';
	wp_nonce_field( 'vt_apply' );
	echo '<p><button class="button button-primary" name="vt_apply" value="1">Apply site settings</button></p></form></div>';
}
