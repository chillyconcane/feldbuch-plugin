<?php
/**
 * Plugin Name: agridoc – Feldbuch für die Landwirtschaft
 * Description: agridoc – Dokumentation leicht gemacht. Flächen (Schläge, Rieden, Parzellen) per Satellitenkarte anlegen und Arbeiten (Pflanzenschutz, Düngung, ...) dokumentieren. PDF-Export für Kontrollen.
 * Version:     0.17.1
 * Requires PHP: 7.4
 * Text Domain: feldbuch
 * License:     GPL-2.0-or-later
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'FELDBUCH_VERSION', '0.17.1' );
define( 'FELDBUCH_DIR', plugin_dir_path( __FILE__ ) );
define( 'FELDBUCH_URL', plugin_dir_url( __FILE__ ) );

require_once FELDBUCH_DIR . 'includes/class-identity.php';
require_once FELDBUCH_DIR . 'includes/class-entry-time.php';
require_once FELDBUCH_DIR . 'includes/class-db.php';
require_once FELDBUCH_DIR . 'includes/class-platform.php';
require_once FELDBUCH_DIR . 'includes/class-geo.php';
require_once FELDBUCH_DIR . 'includes/class-rules.php';
require_once FELDBUCH_DIR . 'includes/class-invite.php';
require_once FELDBUCH_DIR . 'includes/class-client.php';
require_once FELDBUCH_DIR . 'includes/class-pwa.php';
require_once FELDBUCH_DIR . 'includes/class-rest.php';
require_once FELDBUCH_DIR . 'includes/class-planning.php';
require_once FELDBUCH_DIR . 'includes/class-assistant.php';
require_once FELDBUCH_DIR . 'includes/class-pdf.php';
require_once FELDBUCH_DIR . 'includes/class-nitrogen.php';
require_once FELDBUCH_DIR . 'includes/class-app.php';
require_once FELDBUCH_DIR . 'includes/class-access.php';
require_once FELDBUCH_DIR . 'includes/class-admin.php';
require_once FELDBUCH_DIR . 'includes/class-updater.php';

register_activation_hook( __FILE__, array( 'Feldbuch_DB', 'activate' ) );

add_action(
	'plugins_loaded',
	function () {
		Feldbuch_DB::maybe_upgrade();
		Feldbuch_REST::init();
		Feldbuch_Client::init();
		Feldbuch_PWA::init();
		Feldbuch_App::init();
		Feldbuch_Access::init();
		Feldbuch_Admin::init();
		Feldbuch_Updater::init();

		/* Werkzeugleiste: auf der App-Seite für alle ausblenden, sonst nur für Nicht-Administratoren. Abschaltbar mit feldbuch_hide_admin_bar_on_app bzw. feldbuch_hide_admin_bar. */
		add_filter(
			'show_admin_bar',
			function ( $show ) {
				if ( ! $show ) {
					return $show;
				}
				$app_page = Feldbuch_Access::is_app_request();
				if ( $app_page && apply_filters( 'feldbuch_hide_admin_bar_on_app', true ) ) {
					return false;
				}
				if ( ! current_user_can( 'manage_options' ) && apply_filters( 'feldbuch_hide_admin_bar', true ) ) {
					return false;
				}
				return $show;
			},
			99
		);
	}
);
