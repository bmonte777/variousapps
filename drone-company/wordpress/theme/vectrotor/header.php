<!doctype html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script>(function(){var t;try{t=localStorage.getItem('vt-theme')}catch(e){}if(!t){t=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.setAttribute('data-theme',t)})();</script>
<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<a class="skip" href="#main"><?php echo esc_html( vt_t( 'skip' ) ); ?></a>
<header class="site-h"><div class="wrap">
<a class="logo" href="<?php echo esc_url( vt_home_url() ); ?>" aria-label="<?php echo esc_attr( vt_brand()['name'] ); ?>">
<img class="l" src="<?php echo esc_url( get_template_directory_uri() . '/assets/img/logo-light.svg' ); ?>" alt="<?php echo esc_attr( vt_brand()['name'] ); ?>" width="158" height="30">
<img class="d" src="<?php echo esc_url( get_template_directory_uri() . '/assets/img/logo-dark.svg' ); ?>" alt="" width="158" height="30">
</a>
<nav aria-label="<?php echo esc_attr( vt_t( 'menu' ) ); ?>" style="margin-left:auto"><ul class="nav" id="vt-nav">
<?php foreach ( vt_nav_items() as $i ) : ?>
<li><a href="<?php echo esc_url( vt_url( $i[0] ) ); ?>"><?php echo esc_html( $i[1] ); ?></a>
<?php if ( ! empty( $i[2] ) ) : ?><ul class="sub"><?php foreach ( $i[2] as $s ) : ?><li><a href="<?php echo esc_url( vt_url( $s[0] ) ); ?>"><?php echo esc_html( $s[1] ); ?></a></li><?php endforeach; ?></ul><?php endif; ?></li>
<?php endforeach; ?>
</ul></nav>
<div class="tools">
<a class="tbtn" href="<?php echo esc_url( vt_pair_url() ); ?>" hreflang="<?php echo 'pt' === vt_lang() ? 'en' : 'pt-PT'; ?>" aria-label="<?php echo esc_attr( vt_t( 'lang' ) ); ?>"><?php echo 'pt' === vt_lang() ? 'EN' : 'PT'; ?></a>
<button class="tbtn" id="vt-theme" type="button" data-day="<?php echo esc_attr( vt_t( 'day' ) ); ?>" data-night="<?php echo esc_attr( vt_t( 'night' ) ); ?>" data-dayshort="<?php echo esc_attr( vt_t( 'dayshort' ) ); ?>" data-nightshort="<?php echo esc_attr( vt_t( 'nightshort' ) ); ?>" aria-pressed="false"><span><?php echo esc_html( vt_t( 'nightshort' ) ); ?></span></button>
<button class="tbtn menu-btn" id="vt-menu" type="button" aria-expanded="false" aria-controls="vt-nav"><?php echo esc_html( vt_t( 'menu' ) ); ?></button>
</div>
</div></header>
<div class="grad-rule" aria-hidden="true"></div>
<main id="main">
