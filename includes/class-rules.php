<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Gesetzliche Geräteprüfung (Pflanzenschutzgeräte): Regeln je Land/Bundesland.
 *
 * Bewusst als reine Daten gehalten, damit Korrekturen an einer Stelle möglich sind.
 * Stand der Recherche: 2026-12-09. Jede Zeile trägt 'status':
 *   verified = am Verordnungstext oder amtlicher Seite bestätigt
 *   partial  = nur teilweise bestätigt (Standardwerte eingesetzt)
 *   open     = nichts bestätigt (Standardwerte eingesetzt)
 * Die App zeigt bei partial/open einen Hinweis. Das Datum bleibt immer manuell überschreibbar.
 *
 * Parameter:
 *   interval_months   Prüfintervall
 *   new_months        Frist für die Erstprüfung ab Kauf/Inbetriebnahme (null = unbekannt)
 *   new_basis         'purchase' (Kaufdatum) oder 'first_use'
 *   grace             'eom2'      = Plakette gilt bis Ende des übernächsten Monats nach dem gekennzeichneten Monat (AT)
 *                     'halfyear'  = Ende des 6. Kalenderhalbjahres nach der Kontrolle (DE)
 *                     'none'      = taggenau
 */
class Feldbuch_Rules {

	public static function regions() {
		$at = array(
			'interval_months' => 36,
			'new_months'      => 60,
			'new_basis'       => 'purchase',
			'grace'           => 'eom2',
		);
		return array(
			'AT-B'   => $at + array( 'label' => 'Österreich – Burgenland', 'status' => 'partial', 'note' => 'Plakette und Neugeräte-Frist bestätigt, Intervall-Paragraf nicht gelesen (3 Jahre laut BMLUK).' ),
			'AT-K'   => $at + array( 'label' => 'Österreich – Kärnten', 'status' => 'partial', 'note' => 'Nach Auskunft der Landwirtschaftskammer, Verordnungstext nicht gelesen.' ),
			'AT-NOE' => $at + array( 'label' => 'Österreich – Niederösterreich', 'status' => 'verified', 'note' => '' ),
			'AT-OOE' => $at + array( 'label' => 'Österreich – Oberösterreich', 'status' => 'verified', 'note' => '' ),
			'AT-S'   => $at + array( 'label' => 'Österreich – Salzburg', 'status' => 'partial', 'note' => 'Plakettenfrist bestätigt, Intervall und Neugeräte-Frist nicht. Standardwerte österreichweit eingesetzt.' ),
			'AT-ST'  => $at + array( 'label' => 'Österreich – Steiermark', 'status' => 'verified', 'note' => '' ),
			'AT-T'   => $at + array( 'label' => 'Österreich – Tirol', 'status' => 'partial', 'note' => 'Erstkontrolle innerhalb 5 Jahren bestätigt, Intervall nicht. Standardwerte eingesetzt.' ),
			'AT-V'   => $at + array( 'label' => 'Österreich – Vorarlberg', 'status' => 'open', 'note' => 'Nichts bestätigt. Österreichweite Standardwerte eingesetzt.' ),
			'AT-W'   => $at + array( 'label' => 'Österreich – Wien', 'status' => 'verified', 'note' => '' ),
			'DE'     => array(
				'label'           => 'Deutschland',
				'interval_months' => 36,
				'new_months'      => 6,
				'new_basis'       => 'first_use',
				'grace'           => 'halfyear',
				'status'          => 'partial',
				'note'            => 'Für einzelne Gerätearten gelten abweichende Termine (Anlage 5 PflSchGerätV).',
			),
			'CH'     => array(
				'label'           => 'Schweiz',
				'interval_months' => 36,
				'new_months'      => null,
				'new_basis'       => 'purchase',
				'grace'           => 'none',
				'status'          => 'partial',
				'note'            => 'Intervall laut Kantonsunterlagen 3 Jahre (ältere Richtlinien: 4). Neugeräte-Regel nicht bestätigt.',
			),
		);
	}

	public static function region( $code ) {
		$all = self::regions();
		return $all[ $code ] ?? null;
	}

	private static function eom( $ts ) {
		return gmdate( 'Y-m-d', strtotime( gmdate( 'Y-m-t', $ts ) ) );
	}

	/**
	 * Berechnet den Prüfstatus eines Geräts.
	 * Rückgabe: array( 'status' => ok|bald|abgelaufen|unbekannt|aus, 'valid_until' => Y-m-d|null, 'source' => manual|berechnet|neugeraet|null, 'note' => string )
	 * 'aus' = Gerät nicht prüfpflichtig oder Region nicht gesetzt.
	 */
	public static function inspection( $device, $region_code, $today = null ) {
		$out = array( 'status' => 'aus', 'valid_until' => null, 'source' => null, 'note' => '' );
		if ( empty( $device->inspect_required ) ) {
			return $out;
		}
		$rule  = self::region( $region_code );
		$today = $today ?: gmdate( 'Y-m-d' );
		$until = null;

		if ( ! empty( $device->insp_valid_until ) ) {
			$until         = $device->insp_valid_until;
			$out['source'] = 'manual';
		} elseif ( $rule && ! empty( $device->insp_date ) ) {
			$d = strtotime( $device->insp_date . ' 12:00:00 UTC' );
			switch ( $rule['grace'] ) {
				case 'eom2':
					$marked = strtotime( '+' . (int) $rule['interval_months'] . ' months', $d );
					$until  = self::eom( strtotime( '+2 months', strtotime( gmdate( 'Y-m-01', $marked ) . ' 12:00:00 UTC' ) ) );
					break;
				case 'halfyear':
					$y     = (int) gmdate( 'Y', $d );
					$h     = (int) gmdate( 'n', $d ) <= 6 ? 1 : 2;
					$n     = ( $y * 2 + ( $h - 1 ) ) + ( (int) $rule['interval_months'] / 6 );
					$ny    = intdiv( $n, 2 );
					$nh    = $n % 2;
					$until = $nh ? $ny . '-12-31' : $ny . '-06-30';
					break;
				default:
					$until = gmdate( 'Y-m-d', strtotime( '+' . (int) $rule['interval_months'] . ' months', $d ) );
			}
			$out['source'] = 'berechnet';
		} elseif ( $rule && ! empty( $device->purchase_date ) && $rule['new_months'] ) {
			$until         = gmdate( 'Y-m-d', strtotime( '+' . (int) $rule['new_months'] . ' months', strtotime( $device->purchase_date . ' 12:00:00 UTC' ) ) );
			$out['source'] = 'neugeraet';
			$out['note']   = 'Erstprüfung fällig bis (Neugerät)';
		}

		if ( ! $until ) {
			$out['status'] = 'unbekannt';
			return $out;
		}
		$out['valid_until'] = $until;
		$soon               = gmdate( 'Y-m-d', strtotime( $today . ' +60 days' ) );
		$out['status']      = $until < $today ? 'abgelaufen' : ( $until <= $soon ? 'bald' : 'ok' );
		return $out;
	}
}
