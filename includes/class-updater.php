<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Aktualisierung aus GitHub-Releases (chillyconcane/feldbuch-plugin).
 * Neue Version = GitHub-Release mit Tag, z. B. v0.3.2. Das Plugin erscheint dann unter Plugins als Update.
 */
class Feldbuch_Updater {

	const REPO      = 'chillyconcane/feldbuch-plugin';
	const TRANSIENT = 'feldbuch_latest_release';

	public static function init() {
		add_action( 'load-update-core.php', array( __CLASS__, 'maybe_flush' ), 1 );
		add_filter( 'pre_set_site_transient_update_plugins', array( __CLASS__, 'check' ) );
		add_filter( 'auto_update_plugin', array( __CLASS__, 'auto' ), 10, 2 );
		add_filter( 'plugins_api', array( __CLASS__, 'info' ), 10, 3 );
		add_filter( 'upgrader_source_selection', array( __CLASS__, 'fix_folder' ), 10, 4 );
		add_action( 'upgrader_process_complete', array( __CLASS__, 'done' ), 10, 2 );
		add_filter( 'upgrader_pre_download', array( __CLASS__, 'busy' ), 1 );
		add_filter( 'upgrader_pre_install', array( __CLASS__, 'busy' ), 1 );
		add_action( 'admin_notices', array( __CLASS__, 'notice' ) );
	}

	/** Läuft gerade ein Update, wird nicht mehr bei GitHub nachgefragt (sonst bricht das Update-Fenster bei langsamer Verbindung vorzeitig ab). */
	private static $updating = false;

	public static function busy( $value = true ) {
		self::$updating = true;
		return $value;
	}

	/** "Erneut prüfen" in WordPress (force-check) vergisst auch den zwischengespeicherten Release. */
	public static function maybe_flush() {
		if ( isset( $_GET['force-check'] ) && current_user_can( 'update_plugins' ) ) { // phpcs:ignore WordPress.Security.NonceVerification
			delete_site_transient( self::TRANSIENT );
		}
	}

	/** Feldbuch aktualisiert sich selbst (Standard). Abschaltbar mit add_filter( 'feldbuch_auto_update', '__return_false' ). */
	public static function auto( $update, $item ) {
		if ( isset( $item->plugin ) && self::basename() === $item->plugin ) {
			return (bool) apply_filters( 'feldbuch_auto_update', true );
		}
		return $update;
	}

	private static function basename() {
		return plugin_basename( FELDBUCH_DIR . 'feldbuch.php' );
	}

	/** Neuestes Release (1 h zwischengespeichert, Fehler 10 min), oder null. */
	private static function latest() {
		$rel = get_site_transient( self::TRANSIENT );
		if ( false !== $rel ) {
			return empty( $rel ) ? null : $rel;
		}
		if ( self::$updating ) {
			return null; // nichts zwischenspeichern: die Prüfung holt der nächste normale Aufruf nach
		}
		$rel = self::from_api();
		if ( ! $rel ) {
			$rel = self::from_redirect();
		}
		update_option( 'feldbuch_update_status', array( 'time' => time(), 'ok' => (bool) $rel, 'version' => $rel ? $rel['version'] : '', 'note' => self::$note ), false );
		set_site_transient( self::TRANSIENT, $rel ? $rel : array(), $rel ? HOUR_IN_SECONDS : 10 * MINUTE_IN_SECONDS );
		return $rel;
	}

	private static $note = '';

	private static function from_api() {
		$res = wp_remote_get(
			'https://api.github.com/repos/' . self::REPO . '/releases/latest',
			array( 'timeout' => 5, 'headers' => array( 'Accept' => 'application/vnd.github+json', 'User-Agent' => 'Feldbuch-Updater' ) )
		);
		if ( is_wp_error( $res ) ) {
			self::$note = 'API: ' . $res->get_error_message();
			return null;
		}
		$code = wp_remote_retrieve_response_code( $res );
		if ( 200 !== $code ) {
			self::$note = 'API: HTTP ' . $code;
			return null;
		}
		$j = json_decode( wp_remote_retrieve_body( $res ), true );
		if ( is_array( $j ) && ! empty( $j['tag_name'] ) && ! empty( $j['zipball_url'] ) ) {
			return array( 'version' => ltrim( (string) $j['tag_name'], 'vV' ), 'zip' => (string) $j['zipball_url'], 'url' => (string) ( $j['html_url'] ?? '' ), 'notes' => (string) ( $j['body'] ?? '' ) );
		}
		self::$note = 'API: unerwartete Antwort';
		return null;
	}

	/** Ausweichweg ohne API-Limit: github.com/.../releases/latest leitet auf den Tag um. */
	private static function from_redirect() {
		$res = wp_remote_head( 'https://github.com/' . self::REPO . '/releases/latest', array( 'timeout' => 5, 'redirection' => 0, 'headers' => array( 'User-Agent' => 'Feldbuch-Updater' ) ) );
		if ( is_wp_error( $res ) ) {
			self::$note .= ' | Weiterleitung: ' . $res->get_error_message();
			return null;
		}
		$loc = (string) wp_remote_retrieve_header( $res, 'location' );
		if ( preg_match( '#/releases/tag/(v?\d+\.\d+\.\d+)$#', $loc, $m ) ) {
			$tag = $m[1];
			return array(
				'version' => ltrim( $tag, 'vV' ),
				'zip'     => 'https://github.com/' . self::REPO . '/archive/refs/tags/' . $tag . '.zip',
				'url'     => 'https://github.com/' . self::REPO . '/releases/tag/' . $tag,
				'notes'   => '',
			);
		}
		self::$note .= ' | Weiterleitung: HTTP ' . wp_remote_retrieve_response_code( $res );
		return null;
	}

	public static function check( $transient ) {
		if ( ! is_object( $transient ) ) {
			return $transient;
		}
		$rel = self::latest();
		// Installierte Version von der Platte (WordPress liest sie in "checked"): direkt nach einem Update läuft noch der alte Code mit der alten Konstante, das ergab sonst sofort wieder "Update verfügbar" und man musste zweimal aktualisieren.
		$installed = isset( $transient->checked[ self::basename() ] ) ? (string) $transient->checked[ self::basename() ] : FELDBUCH_VERSION;
		if ( $rel && version_compare( $rel['version'], $installed, '>' ) ) {
			$transient->response[ self::basename() ] = (object) array(
				'slug'        => 'feldbuch',
				'plugin'      => self::basename(),
				'new_version' => $rel['version'],
				'url'         => $rel['url'],
				'package'     => $rel['zip'],
				'icons'       => array( '1x' => FELDBUCH_URL . 'assets/agridoc-icon-256.png', '2x' => FELDBUCH_URL . 'assets/agridoc-icon-256.png' ),
			);
		}
		return $transient;
	}

	public static function info( $result, $action, $args ) {
		if ( 'plugin_information' !== $action || empty( $args->slug ) || 'feldbuch' !== $args->slug ) {
			return $result;
		}
		$rel = self::latest();
		if ( ! $rel ) {
			return $result;
		}
		return (object) array(
			'name'          => 'agridoc',
			'slug'          => 'feldbuch',
			'version'       => $rel['version'],
			'homepage'      => 'https://github.com/' . self::REPO,
			'download_link' => $rel['zip'],
			'icons'         => array( '1x' => FELDBUCH_URL . 'assets/agridoc-icon-256.png', '2x' => FELDBUCH_URL . 'assets/agridoc-icon-256.png' ),
			'sections'      => array( 'changelog' => nl2br( esc_html( $rel['notes'] ) ) ),
		);
	}

	/** GitHub-ZIPs enthalten einen Ordner "repo-hash"; er muss "feldbuch" heißen. */
	public static function fix_folder( $source, $remote_source, $upgrader, $hook_extra ) {
		if ( empty( $hook_extra['plugin'] ) || self::basename() !== $hook_extra['plugin'] ) {
			return $source;
		}
		$target = trailingslashit( $remote_source ) . 'feldbuch/';
		if ( trailingslashit( $source ) === $target ) {
			return $source;
		}
		global $wp_filesystem;
		if ( $wp_filesystem && $wp_filesystem->move( untrailingslashit( $source ), untrailingslashit( $target ), true ) ) {
			return $target;
		}
		return new WP_Error( 'feldbuch_update', 'Plugin-Ordner konnte nicht umbenannt werden.' );
	}

	/** Merkt sich ein erfolgreiches Update, damit eine Meldung erscheint, auch wenn WordPress im Update-Fenster nichts mehr ausgibt. */
	public static function done( $upgrader, $extra ) {
		if ( empty( $extra['type'] ) || 'plugin' !== $extra['type'] || empty( $extra['action'] ) || 'update' !== $extra['action'] ) {
			return;
		}
		$list = isset( $extra['plugins'] ) ? (array) $extra['plugins'] : ( isset( $extra['plugin'] ) ? array( $extra['plugin'] ) : array() );
		if ( ! in_array( self::basename(), $list, true ) ) {
			return;
		}
		$file = WP_PLUGIN_DIR . '/' . self::basename();
		if ( ! function_exists( 'get_plugin_data' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}
		$d = file_exists( $file ) ? get_plugin_data( $file, false, false ) : array();
		update_option( 'feldbuch_updated_notice', array( 'version' => $d['Version'] ?? '', 'time' => time() ), false );
		// Zwischenspeicher bleibt bestehen: WordPress prüft direkt nach dem Update erneut, das darf nicht auf GitHub warten.
	}

	public static function notice() {
		$n = get_option( 'feldbuch_updated_notice' );
		if ( ! is_array( $n ) || ! current_user_can( 'update_plugins' ) ) {
			return;
		}
		delete_option( 'feldbuch_updated_notice' );
		echo '<div class="notice notice-success is-dismissible"><p>' . esc_html( 'agridoc wurde' . ( $n['version'] ? ' auf Version ' . $n['version'] : '' ) . ' aktualisiert.' ) . '</p></div>';
	}
}
