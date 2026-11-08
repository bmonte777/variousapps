<?php
if ( ! defined( 'ABSPATH' ) ) { exit; }
add_filter( 'pre_get_document_title', function ( $t ) {
	if ( is_singular() ) {
		$m = get_post_meta( get_queried_object_id(), '_vt_title', true );
		if ( $m ) { return $m; }
	}
	return $t;
} );
add_filter( 'language_attributes', function ( $o ) {
	return preg_replace( '/lang="[^"]*"/', 'lang="' . ( 'pt' === vt_lang() ? 'pt-PT' : 'en' ) . '"', $o );
} );
add_action( 'wp_head', function () {
	$b = vt_brand();
	$id = is_singular() ? get_queried_object_id() : 0;
	$desc = $id ? get_post_meta( $id, '_vt_desc', true ) : '';
	if ( ! $desc && $id && 'post' === get_post_type( $id ) ) { $desc = wp_strip_all_tags( get_the_excerpt( $id ) ); }
	if ( ! $desc ) { $desc = 'pt' === vt_lang() ? $b['tagline_pt'] : $b['tagline_en']; }
	echo '<meta name="description" content="' . esc_attr( $desc ) . '">' . "\n";
	$url = $id ? get_permalink( $id ) : home_url( add_query_arg( array() ) );
	$title = wp_get_document_title();
	echo '<meta property="og:title" content="' . esc_attr( $title ) . '"><meta property="og:description" content="' . esc_attr( $desc ) . '"><meta property="og:url" content="' . esc_url( $url ) . '"><meta property="og:type" content="website"><meta property="og:site_name" content="' . esc_attr( $b['name'] ) . '">' . "\n";
	if ( $id ) {
		$pair = vt_pair_url();
		$en = 'pt' === vt_lang() ? $pair : $url;
		$pt = 'pt' === vt_lang() ? $url : $pair;
		echo '<link rel="alternate" hreflang="en" href="' . esc_url( $en ) . '"><link rel="alternate" hreflang="pt-PT" href="' . esc_url( $pt ) . '"><link rel="alternate" hreflang="x-default" href="' . esc_url( $en ) . '">' . "\n";
	}
	$home = home_url( '/' );
	$graph = array( array( '@type' => 'ProfessionalService', '@id' => $home . '#org', 'name' => $b['name'], 'url' => $home, 'description' => $b['tagline_en'], 'areaServed' => array( 'Portugal', 'Europe' ), 'knowsLanguage' => array( 'en', 'pt-PT' ), 'logo' => get_template_directory_uri() . '/assets/img/favicon-180.png' ) );
	if ( $id ) {
		$type = get_post_meta( $id, '_vt_schema', true );
		if ( 'service' === $type ) { $graph[] = array( '@type' => 'Service', 'name' => get_the_title( $id ), 'description' => $desc, 'provider' => array( '@id' => $home . '#org' ), 'areaServed' => 'Portugal', 'url' => $url ); }
		if ( 'faq' === $type ) {
			$faq = json_decode( (string) get_post_meta( $id, '_vt_faq', true ), true );
			if ( $faq ) { $graph[] = array( '@type' => 'FAQPage', 'mainEntity' => array_map( function ( $x ) { return array( '@type' => 'Question', 'name' => $x[0], 'acceptedAnswer' => array( '@type' => 'Answer', 'text' => $x[1] ) ); }, $faq ) ); }
		}
		if ( 'post' === get_post_type( $id ) ) { $graph[] = array( '@type' => 'BlogPosting', 'headline' => get_the_title( $id ), 'datePublished' => get_the_date( 'c', $id ), 'author' => array( '@id' => $home . '#org' ), 'publisher' => array( '@id' => $home . '#org' ), 'mainEntityOfPage' => $url ); }
		$crumbs = array( array( '@type' => 'ListItem', 'position' => 1, 'name' => $b['name'], 'item' => $home ) );
		$pos = 2;
		foreach ( array_reverse( get_post_ancestors( $id ) ) as $a ) { $crumbs[] = array( '@type' => 'ListItem', 'position' => $pos++, 'name' => get_the_title( $a ), 'item' => get_permalink( $a ) ); }
		$crumbs[] = array( '@type' => 'ListItem', 'position' => $pos, 'name' => get_the_title( $id ), 'item' => $url );
		$graph[] = array( '@type' => 'BreadcrumbList', 'itemListElement' => $crumbs );
	}
	echo '<script type="application/ld+json">' . wp_json_encode( array( '@context' => 'https://schema.org', '@graph' => $graph ), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) . '</script>' . "\n";
}, 5 );
