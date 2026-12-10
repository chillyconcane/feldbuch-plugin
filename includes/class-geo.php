<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** Geometrie-Helfer: Validierung und Flächenberechnung (sphärisch, WGS84). */
class Feldbuch_Geo {

	const R = 6378137.0;

	/** Grundstück (BEV-Katastralmappe, Österreich) an einem Punkt abfragen. Gibt array( geometry, kg, gnr ) oder WP_Error zurück. */
	public static function parcel( $lat, $lng ) {
		$lat = max( -85, min( 85, (float) $lat ) );
		$lng = max( -180, min( 180, (float) $lng ) );
		$x   = $lng * M_PI / 180 * self::R;
		$y   = log( tan( M_PI / 4 + $lat * M_PI / 360 ) ) * self::R;
		$url = add_query_arg(
			array(
				'SERVICE'       => 'WMS',
				'VERSION'       => '1.1.1',
				'REQUEST'       => 'GetFeatureInfo',
				'LAYERS'        => 'KAT_DKM_GST-NFL',
				'QUERY_LAYERS'  => 'KAT_DKM_GST-NFL',
				'SRS'           => 'EPSG:3857',
				'BBOX'          => sprintf( '%F,%F,%F,%F', $x - 50, $y - 50, $x + 50, $y + 50 ),
				'WIDTH'         => 101,
				'HEIGHT'        => 101,
				'X'             => 50,
				'Y'             => 50,
				'INFO_FORMAT'   => 'application/json',
				'FEATURE_COUNT' => 1,
			),
			'https://data.bev.gv.at/geoserver/BEVdataKAT/wms'
		);
		$res = wp_remote_get( $url, array( 'timeout' => 15 ) );
		if ( is_wp_error( $res ) || 200 !== (int) wp_remote_retrieve_response_code( $res ) ) {
			return new WP_Error( 'feldbuch_parcel', 'Das Grundstücksregister (BEV) ist gerade nicht erreichbar.', array( 'status' => 502 ) );
		}
		$j = json_decode( wp_remote_retrieve_body( $res ), true );
		$f = $j['features'][0] ?? null;
		if ( ! $f || ! in_array( $f['geometry']['type'] ?? '', array( 'Polygon', 'MultiPolygon' ), true ) ) {
			return new WP_Error( 'feldbuch_parcel', 'An dieser Stelle wurde kein Grundstück gefunden (nur Österreich).', array( 'status' => 404 ) );
		}
		$conv = function ( $c ) use ( &$conv ) {
			if ( is_numeric( $c[0] ) ) {
				return array( round( $c[0] / self::R * 180 / M_PI, 7 ), round( ( 2 * atan( exp( $c[1] / self::R ) ) - M_PI / 2 ) * 180 / M_PI, 7 ) );
			}
			return array_map( $conv, $c );
		};
		$geo = array( 'type' => $f['geometry']['type'], 'coordinates' => $conv( $f['geometry']['coordinates'] ) );
		return array(
			'geometry' => $geo,
			'kg'       => (string) ( $f['properties']['KG'] ?? '' ),
			'gnr'      => (string) ( $f['properties']['GNR'] ?? '' ),
		);
	}

	/**
	 * Nimmt GeoJSON (Feature, Geometry oder FeatureCollection mit einer Fläche) als String/Array
	 * und gibt eine bereinigte Polygon/MultiPolygon-Geometry zurück oder null.
	 */
	public static function normalize( $input ) {
		if ( is_string( $input ) ) {
			$input = json_decode( $input, true );
		}
		if ( ! is_array( $input ) ) {
			return null;
		}
		if ( ( $input['type'] ?? '' ) === 'FeatureCollection' ) {
			$input = $input['features'][0] ?? null;
			if ( ! is_array( $input ) ) {
				return null;
			}
		}
		if ( ( $input['type'] ?? '' ) === 'Feature' ) {
			$input = $input['geometry'] ?? null;
			if ( ! is_array( $input ) ) {
				return null;
			}
		}
		$type = $input['type'] ?? '';
		$c    = $input['coordinates'] ?? null;
		if ( ! in_array( $type, array( 'Polygon', 'MultiPolygon' ), true ) || ! is_array( $c ) ) {
			return null;
		}
		$polys = 'Polygon' === $type ? array( $c ) : $c;
		$clean = array();
		foreach ( $polys as $poly ) {
			if ( ! is_array( $poly ) || ! $poly ) {
				return null;
			}
			$rings = array();
			foreach ( $poly as $ring ) {
				if ( ! is_array( $ring ) || count( $ring ) < 4 ) {
					return null;
				}
				$r = array();
				foreach ( $ring as $pt ) {
					if ( ! is_array( $pt ) || count( $pt ) < 2 || ! is_numeric( $pt[0] ) || ! is_numeric( $pt[1] ) ) {
						return null;
					}
					$lng = (float) $pt[0];
					$lat = (float) $pt[1];
					if ( abs( $lng ) > 180 || abs( $lat ) > 90 ) {
						return null; // vermutlich nicht WGS84
					}
					$r[] = array( round( $lng, 7 ), round( $lat, 7 ) );
				}
				$rings[] = $r;
			}
			$clean[] = $rings;
		}
		return 'Polygon' === $type
			? array( 'type' => 'Polygon', 'coordinates' => $clean[0] )
			: array( 'type' => 'MultiPolygon', 'coordinates' => $clean );
	}

	/** Fläche in Hektar. */
	public static function area_ha( $geometry ) {
		$polys = 'Polygon' === $geometry['type'] ? array( $geometry['coordinates'] ) : $geometry['coordinates'];
		$m2    = 0.0;
		foreach ( $polys as $poly ) {
			foreach ( $poly as $i => $ring ) {
				$a   = abs( self::ring_area( $ring ) );
				$m2 += 0 === $i ? $a : -$a; // Löcher abziehen
			}
		}
		return round( max( 0, $m2 ) / 10000, 4 );
	}

	/** Mittelpunkt (lat, lng) der äußeren Ringe einer gespeicherten Geometrie (JSON-String oder Array) oder null. */
	public static function center( $geometry ) {
		if ( is_string( $geometry ) ) {
			$geometry = json_decode( $geometry, true );
		}
		if ( ! is_array( $geometry ) || empty( $geometry['coordinates'] ) ) {
			return null;
		}
		$polys = 'Polygon' === ( $geometry['type'] ?? '' ) ? array( $geometry['coordinates'] ) : $geometry['coordinates'];
		$sx    = 0.0;
		$sy    = 0.0;
		$n     = 0;
		foreach ( $polys as $poly ) {
			foreach ( (array) ( $poly[0] ?? array() ) as $pt ) {
				if ( isset( $pt[0], $pt[1] ) ) {
					$sx += (float) $pt[0];
					$sy += (float) $pt[1];
					++$n;
				}
			}
		}
		return $n ? array( round( $sy / $n, 6 ), round( $sx / $n, 6 ) ) : null;
	}

	private static function ring_area( $ring ) {
		$n = count( $ring );
		if ( $n < 4 ) {
			return 0.0;
		}
		$sum = 0.0;
		for ( $i = 0; $i < $n - 1; $i++ ) {
			$p1   = $ring[ $i ];
			$p2   = $ring[ $i + 1 ];
			$sum += deg2rad( $p2[0] - $p1[0] ) * ( 2 + sin( deg2rad( $p1[1] ) ) + sin( deg2rad( $p2[1] ) ) );
		}
		return $sum * self::R * self::R / 2.0;
	}
}
