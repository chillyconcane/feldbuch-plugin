<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** Schlanke Admin-Seite: Betriebe anlegen, Benutzer zuordnen, Community-Anmeldung erlauben. */
class Feldbuch_Admin {

	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
	}

	public static function menu() {
		add_options_page( 'agridoc', 'agridoc', 'manage_options', 'feldbuch', array( __CLASS__, 'page' ) );
	}

	public static function page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		global $wpdb;
		$msg = '';
		if ( isset( $_POST['feldbuch_identity'] ) && check_admin_referer( 'feldbuch_identity' ) ) {
			$act = sanitize_key( wp_unslash( $_POST['feldbuch_identity'] ) );
			if ( 'move' === $act ) {
				Feldbuch_Identity::confirm_move();
				$msg = 'Umzug bestätigt. Die Installations-ID bleibt unverändert.';
			} elseif ( 'new' === $act ) {
				Feldbuch_Identity::new_identity();
				$msg = 'Neue Installations-ID vergeben. Die alte ist als Vorgänger vermerkt.';
			}
		}
		if ( isset( $_POST['feldbuch_admin'] ) && check_admin_referer( 'feldbuch_admin' ) ) {
			update_option( 'feldbuch_allow_signup', empty( $_POST['allow_signup'] ) ? 0 : 1 );
			update_option( 'feldbuch_url_imprint', esc_url_raw( wp_unslash( $_POST['url_imprint'] ?? '' ) ) );
			update_option( 'feldbuch_url_privacy', esc_url_raw( wp_unslash( $_POST['url_privacy'] ?? '' ) ) );
			$name = sanitize_text_field( wp_unslash( $_POST['farm_name'] ?? '' ) );
			if ( '' !== $name ) {
				$email = sanitize_email( wp_unslash( $_POST['owner_email'] ?? '' ) );
				$user  = $email ? get_user_by( 'email', $email ) : wp_get_current_user();
				if ( $user ) {
					$res = Feldbuch_DB::create_farm( $user->ID, $name, sanitize_text_field( wp_unslash( $_POST['betriebsnummer'] ?? '' ) ) );
					$msg = is_wp_error( $res ) ? $res->get_error_message() : 'Betrieb angelegt.';
				} else {
					$msg = 'Benutzer nicht gefunden.';
				}
			} else {
				$msg = 'Einstellungen gespeichert.';
			}
		}
		$farms = $wpdb->get_results( 'SELECT f.*, (SELECT COUNT(*) FROM ' . Feldbuch_DB::t( 'field' ) . ' x WHERE x.farm_id=f.id) AS fields FROM ' . Feldbuch_DB::t( 'farm' ) . ' f ORDER BY f.name' );
		?>
		<div class="wrap">
			<h1><img src="<?php echo esc_url( FELDBUCH_URL . 'assets/agridoc-icon-256.png' ); ?>" alt="" style="width:36px;height:36px;vertical-align:middle;margin-right:8px">agridoc <small style="font-weight:400;font-size:.6em;color:#646970">Dokumentation leicht gemacht</small></h1>
			<?php echo $msg ? '<div class="notice notice-success"><p>' . esc_html( $msg ) . '</p></div>' : ''; ?>
			<?php if ( Feldbuch_Identity::copy_suspected() ) : ?>
				<div class="notice notice-warning"><p><strong>Diese Installation läuft unter einer anderen Adresse als bei der Einrichtung.</strong>
				Ist das ein Umzug, bestätige ihn. Wurde die Datenbank kopiert (z. B. Testsystem), vergib eine neue ID, damit zwei Installationen nicht dieselbe Kennung führen.</p>
				<form method="post"><?php wp_nonce_field( 'feldbuch_identity' ); ?>
					<button class="button" name="feldbuch_identity" value="move">Umzug bestätigen</button>
					<button class="button" name="feldbuch_identity" value="new" onclick="return confirm('Neue Installations-ID vergeben?');">Als neue Installation führen</button>
				</form></div>
			<?php endif; ?>
			<p>Installations-ID: <code><?php echo esc_html( Feldbuch_Identity::install_id() ); ?></code></p>
			<?php $us = get_option( 'feldbuch_update_status' ); ?>
			<p>Version <code><?php echo esc_html( FELDBUCH_VERSION ); ?></code> · Update-Prüfung: <?php echo is_array( $us ) ? esc_html( date_i18n( 'd.m.Y H:i', (int) $us['time'] ) . ' – ' . ( $us['ok'] ? 'neueste Version ' . $us['version'] : 'fehlgeschlagen (' . trim( (string) $us['note'], ' |' ) . ')' ) ) : 'noch nicht erfolgt'; ?></p>
			<p>Füge <code>[feldbuch]</code> auf einer Seite ein. Die Seite ist nur für angemeldete Benutzer nutzbar.</p>
			<form method="post">
				<?php wp_nonce_field( 'feldbuch_admin' ); ?>
				<input type="hidden" name="feldbuch_admin" value="1">
				<h2>Betrieb anlegen</h2>
				<table class="form-table">
					<tr><th>Betriebsname</th><td><input name="farm_name" class="regular-text"></td></tr>
					<tr><th>Betriebsnummer</th><td><input name="betriebsnummer" class="regular-text"></td></tr>
					<tr><th>Inhaber (E-Mail)</th><td><input name="owner_email" type="email" class="regular-text" placeholder="leer = ich selbst"></td></tr>
				</table>
				<h2>Community-Betrieb</h2>
				<label><input type="checkbox" name="allow_signup" value="1" <?php checked( get_option( 'feldbuch_allow_signup', 0 ) ); ?>>
					Angemeldete Benutzer dürfen selbst einen Betrieb anlegen (zentrale Installation für viele kleine Betriebe)</label>
				<h2>Impressum und Datenschutz</h2>
				<p>Die Links erscheinen unten in der App. Wer die Anwendung für andere Betriebe anbietet (Community), braucht ein Impressum und eine Datenschutzerklärung. Die App überträgt die IP-Adresse der Nutzer an Kartenanbieter (Esri, basemap.at, OpenStreetMap) und bei der Ortssuche den Suchtext an Nominatim. Das gehört in die Datenschutzerklärung. Kein Rechtstext, bitte im Zweifel rechtlich prüfen lassen.</p>
				<table class="form-table">
					<tr><th>Impressum (URL)</th><td><input name="url_imprint" type="url" class="regular-text" value="<?php echo esc_attr( get_option( 'feldbuch_url_imprint', '' ) ); ?>"></td></tr>
					<tr><th>Datenschutzerklärung (URL)</th><td><input name="url_privacy" type="url" class="regular-text" value="<?php echo esc_attr( get_option( 'feldbuch_url_privacy', '' ) ); ?>"></td></tr>
				</table>
				<?php if ( get_option( 'feldbuch_allow_signup', 0 ) && ( ! get_option( 'feldbuch_url_imprint', '' ) || ! get_option( 'feldbuch_url_privacy', '' ) ) ) : ?>
					<div class="notice notice-warning inline"><p><strong>Community-Betrieb ist aktiv, aber Impressum oder Datenschutzerklärung fehlt.</strong></p></div>
				<?php endif; ?>
				<?php submit_button(); ?>
			</form>
			<h2>Betriebe</h2>
			<table class="widefat striped"><thead><tr><th>Name</th><th>Betriebsnr.</th><th>Flächen</th></tr></thead><tbody>
			<?php foreach ( $farms as $f ) : ?>
				<tr><td><?php echo esc_html( $f->name ); ?></td><td><?php echo esc_html( $f->betriebsnummer ); ?></td><td><?php echo (int) $f->fields; ?></td></tr>
			<?php endforeach; ?>
			</tbody></table>
		</div>
		<?php
	}
}
