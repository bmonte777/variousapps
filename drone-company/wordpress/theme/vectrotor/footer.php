</main>
<footer class="site-f"><div class="wrap">
<div class="grid g4">
<div><a class="logo" href="<?php echo esc_url( vt_home_url() ); ?>"><img class="l" src="<?php echo esc_url( get_template_directory_uri() . '/assets/img/logo-light.svg' ); ?>" alt="<?php echo esc_attr( vt_brand()['name'] ); ?>" width="158" height="30"><img class="d" src="<?php echo esc_url( get_template_directory_uri() . '/assets/img/logo-dark.svg' ); ?>" alt="" width="158" height="30"></a><p style="margin-top:14px;color:var(--mut)"><?php echo esc_html( 'pt' === vt_lang() ? vt_brand()['tagline_pt'] : vt_brand()['tagline_en'] ); ?></p></div>
<div><h3><?php echo esc_html( vt_t( 'services' ) ); ?></h3><ul><?php foreach ( vt_nav_items()[0][2] as $s ) : ?><li><a href="<?php echo esc_url( vt_url( $s[0] ) ); ?>"><?php echo esc_html( $s[1] ); ?></a></li><?php endforeach; ?></ul></div>
<div><h3><?php echo esc_html( vt_t( 'company' ) ); ?></h3><ul><?php foreach ( array_slice( vt_nav_items(), 3, 4 ) as $s ) : ?><li><a href="<?php echo esc_url( vt_url( $s[0] ) ); ?>"><?php echo esc_html( $s[1] ); ?></a></li><?php endforeach; ?></ul></div>
<div><h3><?php echo esc_html( vt_t( 'contact' ) ); ?></h3><ul><li><a href="mailto:<?php echo esc_attr( 'info@' . vt_brand()['domain'] ); ?>"><?php echo esc_html( 'info@' . vt_brand()['domain'] ); ?></a></li><li><?php echo esc_html( 'pt' === vt_lang() ? 'Lisboa, Portugal' : 'Lisbon, Portugal' ); ?></li><li><a href="<?php echo esc_url( vt_quote_url() ); ?>"><?php echo esc_html( vt_t( 'quote' ) ); ?></a></li><li><a href="<?php echo esc_url( vt_url( 'pt' === vt_lang() ? 'pt/perguntas-frequentes' : 'faq' ) ); ?>"><?php echo esc_html( 'pt' === vt_lang() ? 'Perguntas frequentes' : 'FAQ' ); ?></a></li></ul></div>
</div>
<p class="fine">&copy; <?php echo esc_html( gmdate( 'Y' ) . ' ' . vt_brand()['name'] . '. ' . vt_t( 'rights' ) ); ?></p>
</div></footer>
<?php wp_footer(); ?>
</body></html>
