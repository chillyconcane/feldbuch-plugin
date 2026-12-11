<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** Shortcode [feldbuch]: lädt die Browser-App. Leaflet & Co. liegen lokal im Plugin (keine CDN-Zugriffe, DSGVO). */
class Feldbuch_App {

	public static function init() {
		add_shortcode( 'feldbuch', array( __CLASS__, 'render' ) );
	}

	public static function render() {
		$join = isset( $_GET[ Feldbuch_Invite::PARAM ] ) ? sanitize_text_field( wp_unslash( $_GET[ Feldbuch_Invite::PARAM ] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		if ( ! Feldbuch_Invite::valid_token_format( $join ) ) {
			$join = '';
		}
		$pwa = isset( $_GET['source'] ) && 'pwa' === $_GET['source']; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		if ( ! is_user_logged_in() && '' === $join && ! $pwa ) {
			return '<p>Bitte <a href="' . esc_url( wp_login_url( get_permalink() ) ) . '">anmelden</a>, um agridoc zu nutzen.</p>';
		}
		$u = FELDBUCH_URL . 'assets/';
		wp_enqueue_style( 'fb-leaflet', $u . 'vendor/leaflet/leaflet.css', array(), '1.9.4' );
		wp_enqueue_style( 'fb-draw', $u . 'vendor/leaflet-draw/leaflet.draw.css', array( 'fb-leaflet' ), '1.0.4' );
		wp_enqueue_style( 'fb-app', $u . 'app.css', array( 'fb-draw' ), FELDBUCH_VERSION );
		wp_enqueue_script( 'fb-leaflet', $u . 'vendor/leaflet/leaflet.js', array(), '1.9.4', true );
		wp_enqueue_script( 'fb-draw', $u . 'vendor/leaflet-draw/leaflet.draw.js', array( 'fb-leaflet' ), '1.0.4', true );
		wp_enqueue_script( 'fb-shp', $u . 'vendor/shp/shp.min.js', array(), '6', true );
		wp_enqueue_style( 'fb-schemes', $u . 'schemes.css', array( 'fb-app' ), FELDBUCH_VERSION );
		wp_enqueue_style( 'fb-setup', $u . 'setup.css', array( 'fb-app' ), FELDBUCH_VERSION );
		wp_enqueue_style( 'fb-busy', $u . 'busy.css', array( 'fb-app' ), FELDBUCH_VERSION );
		wp_enqueue_style( 'fb-simple', $u . 'simple.css', array( 'fb-app', 'fb-busy' ), FELDBUCH_VERSION );
		wp_enqueue_style( 'fb-help', $u . 'help.css', array( 'fb-app', 'fb-simple' ), FELDBUCH_VERSION );
		wp_enqueue_script( 'fb-prefs', $u . 'prefs.js', array(), FELDBUCH_VERSION, true );
		wp_enqueue_script( 'fb-busy', $u . 'busy.js', array(), FELDBUCH_VERSION, true );
		wp_enqueue_script( 'fb-simple', $u . 'simple.js', array( 'fb-prefs' ), FELDBUCH_VERSION, true );
		wp_enqueue_script( 'fb-help', $u . 'help.js', array(), FELDBUCH_VERSION, true );
		wp_enqueue_script( 'fb-setup', $u . 'setup.js', array( 'fb-qr' ), FELDBUCH_VERSION, true );
		wp_enqueue_script( 'fb-qr', $u . 'vendor/qrcode/qrcode.js', array(), '2.0.4', true );
		wp_enqueue_script( 'fb-app', $u . 'app.js', array( 'fb-draw', 'fb-shp', 'fb-qr', 'fb-prefs', 'fb-busy', 'fb-simple', 'fb-help', 'fb-setup' ), FELDBUCH_VERSION, true );
		wp_localize_script(
			'fb-app',
			'FELDBUCH',
			array(
				'rest'        => esc_url_raw( rest_url( Feldbuch_REST::NS ) ),
				'nonce'       => is_user_logged_in() ? wp_create_nonce( 'wp_rest' ) : '',
				'join'        => $join,
				'pwa'         => $pwa && ! is_user_logged_in(),
				'scheme'      => is_user_logged_in() ? (string) get_user_meta( get_current_user_id(), 'feldbuch_scheme', true ) : '',
				'mode'        => is_user_logged_in() ? (string) get_user_meta( get_current_user_id(), 'feldbuch_mode', true ) : '',
				'install'     => Feldbuch_Identity::install_id(),
				'userId'      => get_current_user_id(),
				'themeVersion' => (string) wp_get_theme()->get( 'Version' ),
				'logo'        => $u . 'agridoc-logo.svg',
				'version'     => FELDBUCH_VERSION,
				'today'       => Feldbuch_Entry_Time::today(),
				'nowTime'     => current_time( 'H:i' ),
				'lateDays'    => Feldbuch_Entry_Time::late_days(),
				'timeZone'    => Feldbuch_Entry_Time::timezone_label(),
				'loggedIn'    => is_user_logged_in(),
				'loginUrl'    => wp_login_url( '' !== $join ? add_query_arg( Feldbuch_Invite::PARAM, $join, get_permalink() ) : get_permalink() ),
				'appUrl'      => esc_url_raw( get_permalink() ),
				'canCreate'   => current_user_can( 'manage_options' ) || (bool) get_option( 'feldbuch_allow_signup', 0 ),
				'isAdmin'     => current_user_can( 'manage_options' ),
				'adminUrl'    => esc_url_raw( admin_url() ),
				'logoutUrl'   => esc_url_raw( wp_logout_url( get_permalink() ) ),
				'leafletImgs' => $u . 'vendor/leaflet/images/',
				'ocr'         => $u . 'vendor/tesseract/',
				'icon'        => $u . 'agridoc-icon-256.png',
				'assets'      => $u,
				'legal'       => array(
					'imprint' => esc_url( get_option( 'feldbuch_url_imprint', '' ) ),
					'privacy' => esc_url( get_option( 'feldbuch_url_privacy', '' ) ),
				),
				'helpUrl'     => esc_url_raw( get_option( 'feldbuch_url_help', '' ) ),
				'supportUrl'  => esc_url_raw( get_option( 'feldbuch_url_support', '' ) ),
			)
		);
		return '<div id="feldbuch-app" class="fb-app"><p>agridoc wird geladen …</p></div>';
	}
}
