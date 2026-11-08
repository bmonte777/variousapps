<?php
if ( ! defined( 'ABSPATH' ) ) { exit; }
function vt_lang() {
	if ( is_page() ) {
		$id = get_queried_object_id();
		$anc = get_post_ancestors( $id );
		$root = $anc ? end( $anc ) : $id;
		return 'pt' === get_post_field( 'post_name', $root ) ? 'pt' : 'en';
	}
	if ( is_singular( 'post' ) ) {
		return get_post_meta( get_queried_object_id(), '_vt_lang', true ) === 'pt' ? 'pt' : 'en';
	}
	$p = wp_parse_url( $_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH );
	return ( $p && preg_match( '#(^|/)pt(/|$)#', $p ) ) ? 'pt' : 'en';
}
function vt_t( $k ) {
	$s = array(
		'en' => array( 'skip' => 'Skip to content', 'menu' => 'Menu', 'quote' => 'Get a quote', 'day' => 'Switch to Day mode', 'night' => 'Switch to Night mode', 'dayshort' => 'Day', 'nightshort' => 'Night', 'lang' => 'Ler em português', 'blog' => 'Blog', 'contact' => 'Contact', 'rights' => 'All rights reserved.', 'read' => 'Read more', 'services' => 'Services', 'company' => 'Company', 'back' => 'Back to blog', '404t' => 'Page not found', '404p' => 'The page you are looking for has moved or does not exist.', '404b' => 'Back to home' ),
		'pt' => array( 'skip' => 'Saltar para o conteúdo', 'menu' => 'Menu', 'quote' => 'Pedir orçamento', 'day' => 'Mudar para modo Dia', 'night' => 'Mudar para modo Noite', 'dayshort' => 'Dia', 'nightshort' => 'Noite', 'lang' => 'Read in English', 'blog' => 'Blogue', 'contact' => 'Contacto', 'rights' => 'Todos os direitos reservados.', 'read' => 'Ler mais', 'services' => 'Serviços', 'company' => 'Empresa', 'back' => 'Voltar ao blogue', '404t' => 'Página não encontrada', '404p' => 'A página que procura mudou de sítio ou não existe.', '404b' => 'Voltar ao início' ),
	);
	return $s[ vt_lang() ][ $k ] ?? $k;
}
function vt_url( $path ) {
	if ( '' === $path || 'home' === $path ) { return home_url( '/' ); }
	return home_url( '/' . trim( $path, '/' ) . '/' );
}
function vt_nav_items() {
	if ( 'pt' === vt_lang() ) {
		return array(
			array( 'pt/servicos', 'Serviços', array( array( 'pt/servicos/lavagem-com-drone', 'Lavagem com drone' ), array( 'pt/servicos/inspecao', 'Inspeção' ), array( 'pt/servicos/levantamentos', 'Levantamentos' ) ) ),
			array( 'pt/setores', 'Setores' ),
			array( 'pt/precos', 'Preços' ),
			array( 'pt/tecnologia', 'Tecnologia' ),
			array( 'pt/seguranca', 'Segurança' ),
			array( 'pt/casos', 'Casos' ),
			array( 'pt/sobre', 'Sobre' ),
			array( 'pt/blogue', 'Blogue' ),
			array( 'pt/contacto', 'Contacto' ),
		);
	}
	return array(
		array( 'services', 'Services', array( array( 'services/drone-washing', 'Drone washing' ), array( 'services/inspection', 'Inspection' ), array( 'services/survey', 'Survey' ) ) ),
		array( 'industries', 'Industries' ),
		array( 'pricing', 'Pricing' ),
		array( 'technology', 'Technology' ),
		array( 'safety', 'Safety' ),
		array( 'case-studies', 'Cases' ),
		array( 'about', 'About' ),
		array( 'blog', 'Blog' ),
		array( 'contact', 'Contact' ),
	);
}
function vt_quote_url() { return vt_url( 'pt' === vt_lang() ? 'pt/precos#orcamento' : 'pricing#quote' ); }
function vt_home_url() { return vt_url( 'pt' === vt_lang() ? 'pt' : '' ); }
function vt_pair_url() {
	$other = 'pt' === vt_lang() ? '' : 'pt';
	if ( is_singular() ) {
		$p = get_post_meta( get_queried_object_id(), '_vt_pair', true );
		if ( '__home' === $p ) { return home_url( '/' ); }
		if ( $p ) { return vt_url( $p ); }
	}
	return vt_url( $other );
}
