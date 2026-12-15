import json
from pathlib import Path

import pytest

from app import location_code

FIXTURE = json.loads((Path(__file__).parent / 'fixtures' / 'live_location_codes.json').read_text())
POINTS = FIXTURE['points'] + [FIXTURE['site_sample']]


def _metres_between(lat_a: float, lon_a: float, lat_b: float, lon_b: float) -> float:
    import math

    d_lat = (lat_a - lat_b) * 111_320
    d_lon = (lon_a - lon_b) * 111_320 * math.cos(math.radians((lat_a + lat_b) / 2))
    return math.hypot(d_lat, d_lon)


def test_fixture_has_the_live_points() -> None:
    assert len(FIXTURE['points']) == 72
    assert {point['code'][:2] for point in FIXTURE['points']} == {'AN', 'BI', 'RM'}


@pytest.mark.parametrize('point', POINTS, ids=[p['code'] for p in POINTS])
def test_point_encodes_to_the_live_code(point) -> None:
    assert location_code.encode(point['latitude'], point['longitude']) == point['code']


@pytest.mark.parametrize('point', POINTS, ids=[p['code'] for p in POINTS])
def test_code_decodes_to_a_point_that_reencodes(point) -> None:
    decoded = location_code.decode(point['code'])
    assert decoded is not None
    assert decoded.code == point['code']
    assert location_code.encode(decoded.latitude, decoded.longitude) == point['code']
    # The sample point sits inside the 5 m square, so its distance to the centre is at most half the diagonal.
    assert _metres_between(decoded.latitude, decoded.longitude, point['latitude'], point['longitude']) < 3.6
    bounds = decoded.spot_bounds
    assert bounds['south'] <= point['latitude'] <= bounds['north']
    assert bounds['west'] <= point['longitude'] <= bounds['east']
    area = decoded.area_bounds
    assert area['south'] <= bounds['south'] and bounds['north'] <= area['north']
    assert area['west'] <= bounds['west'] and bounds['east'] <= area['east']


def test_known_centres() -> None:
    for known in FIXTURE['known_centres']:
        decoded = location_code.decode(known['code'])
        assert decoded is not None
        assert _metres_between(decoded.latitude, decoded.longitude, known['latitude'], known['longitude']) < 3.6


def test_decode_reports_region_area_and_spot() -> None:
    decoded = location_code.decode('BI-CNZA-6847')
    assert decoded is not None
    assert (decoded.region, decoded.area, decoded.spot) == ('BI', 'CNZA', '6847')


@pytest.mark.parametrize('typed', ['bi-cnza-6847', 'BI CNZA 6847', 'BICNZA6847', '  bi-cnza 6847 ', 'Bi\tCnza\t6847'])
def test_normalize_accepts_loose_typing(typed: str) -> None:
    assert location_code.normalize(typed) == 'BI-CNZA-6847'


@pytest.mark.parametrize(
    'bad',
    [
        '',
        'BI-CNZA-684',
        'BI-CNZA-68477',
        'BI-CNZI-6847',  # I is not in the alphabet
        'BI-CNZ-6847',
        'XX-CNZA-6847',
        'BI-CNZA-68A7',
        'EG-BN-N1-0000000000-00',
        'BI-' + 'A' * 60,
        'BI-ZZZZ-0000',  # area index beyond the Bioko grid
    ],
)
def test_invalid_codes_are_rejected(bad: str) -> None:
    assert location_code.decode(bad) is None
    assert location_code.normalize(bad) is None


def test_decode_rejects_non_strings() -> None:
    assert location_code.decode(None) is None  # type: ignore[arg-type]


@pytest.mark.parametrize('lat,lon', [(0.0, 0.0), (48.85, 2.35), (3.75, 20.0), (-40.0, 8.5), (90.0, 8.5)])
def test_points_outside_every_grid_return_none(lat: float, lon: float) -> None:
    assert location_code.encode(lat, lon) is None


@pytest.mark.parametrize('lat,lon', [(float('nan'), 8.78), (3.75, float('inf')), (None, 8.78), ('x', 8.78)])
def test_non_finite_or_non_numeric_points_return_none(lat, lon) -> None:
    assert location_code.encode(lat, lon) is None
