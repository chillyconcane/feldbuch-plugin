<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * PWA-Hülle: Web-App-Manifest, Service Worker, Head-Tags, Registrierung.
 * Der Service Worker speichert statische Dateien unter assets/ und die zuletzt geladene
 * App-Seite als Offline-Hülle, nie Daten oder REST-Antworten.
 */
class Feldbuch_PWA {
	const THEME = '#2f5d3a';
	const BG    = '#f6f1e7';

	public static function init() {
		add_action( 'init', array( __CLASS__, 'maybe_serve' ), 0 );
		add_action( 'wp_head', array( __CLASS__, 'head' ), 5 );
		add_action( 'wp_footer', array( __CLASS__, 'footer' ), 50 );
	}

	/** Pfad der App-Seite mit abschließendem Schrägstrich (Scope), '' wenn es keine App-Seite gibt. */
	private static function scope_path() {
		$url = Feldbuch_Access::app_url();
		if ( ! $url ) {
			return '';
		}
		$path = wp_parse_url( $url, PHP_URL_PATH );
		return trailingslashit( $path ? $path : '/' );
	}

	/** Manifest als Array (testbar ohne Ausgabe). */
	public static function manifest() {
		$url   = Feldbuch_Access::app_url();
		$scope = self::scope_path();
		if ( ! $url ) {
			return null;
		}
		$icons = FELDBUCH_URL . 'assets/';
		return array(
			'id'               => $scope . '?source=pwa',
			'name'             => 'agridoc',
			'short_name'       => 'agridoc',
			'lang'             => 'de',
			'start_url'        => add_query_arg( 'source', 'pwa', $url ),
			'scope'            => $scope,
			'display'          => 'standalone',
			'theme_color'      => self::THEME,
			'background_color' => self::BG,
			'icons'            => array(
				array( 'src' => $icons . 'icon-192.png', 'sizes' => '192x192', 'type' => 'image/png', 'purpose' => 'any' ),
				array( 'src' => $icons . 'icon-512.png', 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'any' ),
				array( 'src' => $icons . 'icon-maskable-512.png', 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'maskable' ),
			),
		);
	}

	public static function maybe_serve() {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended
		if ( isset( $_GET['feldbuch_manifest'] ) ) {
			self::serve_manifest();
		} elseif ( isset( $_GET['feldbuch_sw'] ) ) {
			self::serve_sw();
		}
		// phpcs:enable
	}

	private static function serve_manifest() {
		$m = self::manifest();
		if ( ! $m ) {
			status_header( 404 );
			exit;
		}
		header( 'Content-Type: application/manifest+json; charset=utf-8' );
		header( 'Cache-Control: public, max-age=3600' );
		echo wp_json_encode( $m, JSON_UNESCAPED_SLASHES ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		exit;
	}

	private static function serve_sw() {
		$scope = self::scope_path();
		$file  = FELDBUCH_DIR . 'assets/sw.js';
		if ( ! $scope || ! is_readable( $file ) ) {
			status_header( 404 );
			exit;
		}
		$js = strtr(
			(string) file_get_contents( $file ), // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
			array(
				'__FELDBUCH_VERSION__' => FELDBUCH_VERSION,
				'__FELDBUCH_ASSETS__'  => FELDBUCH_URL . 'assets/',
				'__FELDBUCH_SCOPE__'   => $scope,
			)
		);
		header( 'Content-Type: application/javascript; charset=utf-8' );
		header( 'Service-Worker-Allowed: ' . $scope );
		header( 'Cache-Control: no-cache, no-store, must-revalidate, max-age=0' );
		header( 'Pragma: no-cache' );
		header( 'Expires: 0' );
		header( 'X-Content-Type-Options: nosniff' );
		echo $js; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		exit;
	}

	private static function is_app_page() {
		return is_singular() && in_array( (int) get_queried_object_id(), Feldbuch_Access::app_page_ids(), true );
	}

	public static function head() {
		if ( ! self::is_app_page() ) {
			return;
		}
		$home = trailingslashit( home_url( '/' ) );
		echo '<link rel="manifest" href="' . esc_url( $home . '?feldbuch_manifest=1' ) . '">' . "\n";
		echo '<meta name="theme-color" content="' . esc_attr( self::THEME ) . '">' . "\n";
		echo '<link rel="apple-touch-icon" href="' . esc_url( FELDBUCH_URL . 'assets/icon-192.png' ) . '">' . "\n";
		echo '<meta name="mobile-web-app-capable" content="yes">' . "\n";
		echo '<meta name="apple-mobile-web-app-capable" content="yes">' . "\n";
		echo '<meta name="apple-mobile-web-app-title" content="agridoc">' . "\n";
	}

	public static function footer() {
		if ( ! self::is_app_page() ) {
			return;
		}
		$sw    = trailingslashit( home_url( '/' ) ) . '?feldbuch_sw=1';
		$scope = self::scope_path();
		echo '<script>if("serviceWorker" in navigator){window.addEventListener("load",function(){navigator.serviceWorker.register(' . wp_json_encode( $sw ) . ',{scope:' . wp_json_encode( $scope ) . '}).then(function(){return navigator.serviceWorker.ready;}).then(function(reg){var u=[],r=[];try{performance.getEntriesByType("resource").forEach(function(e){if(e.name.indexOf(location.origin)===0){r.push(e.name);}});}catch(e){}if(reg.active){reg.active.postMessage({type:"cache-urls",shell:location.href,urls:r});}}).catch(function(){});});}</script>' . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	}
}
