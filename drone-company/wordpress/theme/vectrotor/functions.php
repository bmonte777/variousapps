<?php
if ( ! defined( 'ABSPATH' ) ) { exit; }
define( 'VT_VER', '1.0.0' );
require get_template_directory() . '/inc/i18n.php';
require get_template_directory() . '/inc/seo.php';
require get_template_directory() . '/inc/forms.php';
require get_template_directory() . '/inc/setup.php';

function vt_brand() {
	static $b = null;
	if ( null === $b ) {
		$b = json_decode( file_get_contents( get_template_directory() . '/assets/brand.json' ), true );
	}
	return $b;
}
add_action( 'after_setup_theme', function () {
	add_theme_support( 'title-tag' );
	add_theme_support( 'post-thumbnails' );
	add_theme_support( 'html5', array( 'search-form', 'gallery', 'caption', 'style', 'script' ) );
	add_theme_support( 'responsive-embeds' );
	add_theme_support( 'wp-block-styles' );
} );
add_action( 'wp_enqueue_scripts', function () {
	$dir = get_template_directory();
	$uri = get_template_directory_uri();
	wp_enqueue_style( 'vectrotor', get_stylesheet_uri(), array(), filemtime( $dir . '/style.css' ) );
	wp_enqueue_script( 'vectrotor', $uri . '/assets/main.js', array(), filemtime( $dir . '/assets/main.js' ), array( 'in_footer' => true, 'strategy' => 'defer' ) );
	if ( ! is_admin() ) {
		wp_dequeue_style( 'wp-block-library-theme' );
		wp_dequeue_style( 'global-styles' );
	}
}, 20 );
add_action( 'wp_head', function () {
	$u = get_template_directory_uri();
	echo '<link rel="icon" href="' . esc_url( $u . '/assets/img/favicon.svg' ) . '" type="image/svg+xml">';
	echo '<link rel="apple-touch-icon" href="' . esc_url( $u . '/assets/img/favicon-180.png' ) . '">';
	echo '<link rel="preload" href="' . esc_url( $u . '/assets/fonts/geist-latin-wght-normal.woff2' ) . '" as="font" type="font/woff2" crossorigin>';
}, 2 );
add_action( 'init', function () {
	remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
	remove_action( 'wp_print_styles', 'print_emoji_styles' );
	add_filter( 'comments_open', '__return_false' );
} );

/* Placeholder: [vt_ph shoot="..." size="1600x900" where="..."] */
add_shortcode( 'vt_ph', function ( $a ) {
	$a = shortcode_atts( array( 'shoot' => '', 'size' => '1600 x 900', 'where' => '', 'video' => '' ), $a );
	$is_pt = 'pt' === vt_lang();
	$kind  = $a['video'] ? ( $is_pt ? 'VÍDEO A FILMAR' : 'VIDEO TO SHOOT' ) : ( $is_pt ? 'FOTO A TIRAR' : 'PHOTO TO SHOOT' );
	$l1    = $is_pt ? 'Dimensões' : 'Dimensions';
	$l2    = $is_pt ? 'Substituir em' : 'Replace in';
	return '<div class="ph" role="img" aria-label="' . esc_attr( $kind . ': ' . $a['shoot'] ) . '"><span class="mono">' . esc_html( $kind ) . '</span><strong>' . esc_html( $a['shoot'] ) . '</strong><span class="mono">' . esc_html( $l1 . ': ' . $a['size'] . ' px' ) . '</span><span class="mono">' . esc_html( $l2 . ': ' . $a['where'] ) . '</span></div>';
} );
/* Testimonial slot: [vt_testimonial quote="" name=""] */
add_shortcode( 'vt_testimonial', function ( $a ) {
	$a = shortcode_atts( array( 'quote' => '', 'name' => '' ), $a );
	$is_pt = 'pt' === vt_lang();
	$q = $a['quote'] ? $a['quote'] : ( $is_pt ? '[Espaço para testemunho: cole aqui a frase de um cliente real]' : '[Testimonial slot: paste a real client quote here]' );
	$n = $a['name'] ? $a['name'] : ( $is_pt ? 'Nome, cargo, empresa' : 'Name, role, company' );
	return '<blockquote class="card quote" style="margin:0">' . esc_html( $q ) . '<cite>' . esc_html( $n ) . '</cite></blockquote>';
} );
/* Post listing: [vt_posts] */
add_shortcode( 'vt_posts', function () {
	$q = new WP_Query( array( 'post_type' => 'post', 'posts_per_page' => 24, 'meta_key' => '_vt_lang', 'meta_value' => vt_lang() ) );
	if ( ! $q->have_posts() ) { return ''; }
	$h = '<div class="grid g3">';
	while ( $q->have_posts() ) {
		$q->the_post();
		$h .= '<article class="card"><p class="mono">' . esc_html( vt_date() ) . '</p><h3><a href="' . esc_url( get_permalink() ) . '">' . esc_html( get_the_title() ) . '</a></h3><p>' . esc_html( get_the_excerpt() ) . '</p></article>';
	}
	wp_reset_postdata();
	return $h . '</div>';
} );

function vt_date() {
	$t = get_post_timestamp();
	if ( 'pt' !== vt_lang() ) { return wp_date( 'j F Y', $t ); }
	$m = array( 'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro' );
	return wp_date( 'j', $t ) . ' de ' . $m[ (int) wp_date( 'n', $t ) - 1 ] . ' de ' . wp_date( 'Y', $t );
}
