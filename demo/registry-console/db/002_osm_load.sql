-- Load the OpenStreetMap CSV extracts (osm_extract.py) and derive the reference layers.
-- Run with psql from the directory holding the CSV files: psql -v ON_ERROR_STOP=1 -f 002_osm_load.sql

create temporary table s_admin (osm_id text, fclass text, name text, wkb text);
create temporary table s_place (osm_id text, fclass text, name text, population text, wkb text);
create temporary table s_road (osm_id text, fclass text, name text, ref text, wkb text);
create temporary table s_building (osm_id text, type text, name text, wkb text);
create temporary table s_poi (osm_id text, fclass text, name text, wkb text);

\copy s_admin from 'admin_area.csv' with (format csv, header true)
\copy s_place from 'place.csv' with (format csv, header true)
\copy s_road from 'road.csv' with (format csv, header true)
\copy s_building from 'building.csv' with (format csv, header true)
\copy s_poi from 'poi.csv' with (format csv, header true)
\copy s_poi from 'poi_area.csv' with (format csv, header true)

begin;

-- Province boundaries (OSM admin level 4), matched by name to the governed package.
update province p set geom = st_multi(st_makevalid(st_geomfromwkb(decode(a.wkb, 'hex'), 4326)))
from s_admin a
where a.fclass = 'admin_level4' and a.name = p.name;

-- District boundaries where OSM has them (level 5 on Bioko, level 6 on the mainland).
with names (district_code, osm_name) as (
  values
    ('BN-D-MALABO', 'Distrito de Malabo'), ('BN-D-BANEY', 'Distrito de Baney'),
    ('WN-D-ACONIBE', 'Aconibe'), ('CS-D-AKURENAM', 'Acurenam'), ('WN-D-ANISOK', 'Añisoc'),
    ('LI-D-BATA', 'Bata'), ('LI-D-COGO', 'Cogo'), ('KN-D-EBIBEYIN', 'Ebebiyín'),
    ('CS-D-EVINAYONG', 'Evinayong'), ('LI-D-MBINI', 'Mbini'), ('KN-D-MICOMISENG', 'Micomeseng'),
    ('WN-D-MONGOMO', 'Mongomo'), ('CS-D-NIEFANG', 'Niefang'), ('KN-D-NSOK-NSOMO', 'Nsok Nsomo'),
    ('WN-D-NSORK', 'Nsork')
)
update district d set geom = st_multi(st_makevalid(st_geomfromwkb(decode(a.wkb, 'hex'), 4326)))
from names n
join s_admin a on a.name = n.osm_name and a.fclass in ('admin_level5', 'admin_level6')
where d.code = n.district_code;

-- Annobón is one district: the province boundary is its boundary.
update district d set geom = p.geom from province p where d.code = 'AN-D-SAN-ANTONIO-DE-PALE' and p.code = 'AN';

update district d set seat = (
  select st_geomfromwkb(decode(s.wkb, 'hex'), 4326)
  from s_place s
  where s.name = d.seat_name and s.fclass in ('city', 'town', 'village', 'national_capital', 'suburb')
  order by case s.fclass when 'city' then 0 when 'national_capital' then 0 when 'town' then 1 else 2 end
  limit 1
);

-- Roads.
insert into road (id, name, ref, road_class, osm_class, geom)
select row_number() over (order by s.osm_id),
       nullif(s.name, ''), nullif(s.ref, ''),
       case
         when s.fclass in ('residential', 'living_street', 'pedestrian', 'tertiary', 'tertiary_link', 'secondary', 'secondary_link', 'primary', 'primary_link') then 'street'
         when s.fclass in ('trunk', 'trunk_link', 'motorway', 'motorway_link', 'unclassified') then 'road'
         when s.fclass = 'service' then 'service-road'
         when s.fclass like 'track%' then 'track'
         when s.fclass in ('footway', 'path', 'steps') then 'path'
         else 'unknown'
       end,
       s.fclass,
       st_geomfromwkb(decode(s.wkb, 'hex'), 4326)
from s_road s
where geometrytype(st_geomfromwkb(decode(s.wkb, 'hex'), 4326)) = 'LINESTRING';

-- Localities.
insert into locality (id, name, locality_type, geom)
select row_number() over (order by s.osm_id), s.name,
       case s.fclass
         when 'suburb' then 'neighbourhood'
         when 'village' then 'village'
         when 'hamlet' then 'village'
         else 'settlement'
       end,
       st_geomfromwkb(decode(s.wkb, 'hex'), 4326)
from s_place s
where s.name <> '' and s.fclass in ('city', 'town', 'national_capital', 'suburb', 'village', 'hamlet', 'locality');

-- Landmarks from points of interest (area features reduced to a point on their surface).
insert into landmark (id, name, landmark_type, osm_class, geom)
select row_number() over (order by s.osm_id), nullif(s.name, ''),
       case
         when s.fclass in ('school', 'university', 'college', 'kindergarten') then 'school'
         when s.fclass in ('hospital', 'clinic', 'doctors', 'pharmacy', 'dentist') then 'clinic'
         when s.fclass in ('marketplace', 'supermarket', 'mall') then 'market'
         when s.fclass in ('place_of_worship', 'church', 'mosque') then 'religious-site'
         when s.fclass in ('town_hall', 'courthouse', 'police', 'post_office', 'embassy', 'fire_station', 'prison', 'public_building') then 'public-office'
         else 'other'
       end,
       s.fclass,
       st_pointonsurface(st_geomfromwkb(decode(s.wkb, 'hex'), 4326))
from s_poi s;

-- Buildings.
insert into building (id, osm_type, name, footprint, centroid, area_m2)
select row_number() over (order by s.osm_id), nullif(s.type, ''), nullif(s.name, ''),
       st_multi(g), st_pointonsurface(g), st_area(g::geography)
from (
  select osm_id, type, name, st_makevalid(st_geomfromwkb(decode(wkb, 'hex'), 4326)) as g from s_building
) s
where geometrytype(s.g) in ('POLYGON', 'MULTIPOLYGON');

commit;

analyze province; analyze district; analyze road; analyze locality; analyze building;

begin;

-- Province: the boundary a building sits in, or the nearest one for buildings on the coast edge.
update building b set province_code = p.code from province p where st_intersects(p.geom, b.centroid);
update building b set province_code = (select p.code from province p order by p.geom <-> b.centroid limit 1)
where b.province_code is null;

-- District: its boundary where OSM has one, otherwise the nearest district seat in the province.
update building b set district_code = d.code
from district d
where d.geom is not null and d.province_code = b.province_code and st_intersects(d.geom, b.centroid);
update building b set district_code = (
  select d.code from district d where d.province_code = b.province_code and d.seat is not null order by d.seat <-> b.centroid limit 1
)
where b.district_code is null;

-- Nearest road within about 150 m, and the entrance: the point on the outline closest to it.
update building b set road_id = (
  select r.id from road r where st_dwithin(r.geom, b.centroid, 0.0014) order by r.geom <-> b.centroid limit 1
);
update building b set entrance = st_closestpoint(st_boundary(b.footprint), r.geom)
from road r where r.id = b.road_id;
update building b set entrance = st_closestpoint(st_boundary(b.footprint), b.centroid) where b.entrance is null;

-- Locality: the nearest named place within 4 km, neighbourhoods first inside towns.
update building b set locality_id = (
  select l.id from locality l
  where st_dwithin(l.geom, b.centroid, 0.036)
  order by (l.geom <-> b.centroid) * case l.locality_type when 'neighbourhood' then 0.6 else 1 end
  limit 1
);

update locality l set district_code = (
  select d.code from district d where d.geom is not null and st_intersects(d.geom, l.geom) limit 1
);

-- Addressable: a real structure of a plausible size (not ruins, greenhouses or roofs alone).
update building set eligible = true
where district_code is not null
  and area_m2 between 15 and 5000
  and coalesce(osm_type, 'yes') not in ('ruins', 'construction', 'greenhouse', 'roof', 'hangar', 'shed', 'container', 'carport', 'toilets');

-- Simplified outlines for the overview maps.
update province set geom_simple = st_multi(st_simplifypreservetopology(geom, 0.002)) where geom is not null;
update district set geom_simple = st_multi(st_simplifypreservetopology(geom, 0.001)) where geom is not null;

commit;

analyze building; analyze locality;

select p.code, count(b.*) filter (where b.eligible) as eligible, count(b.*) as all_buildings
from province p left join building b on b.province_code = p.code group by p.code order by p.code;
