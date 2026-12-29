"""Descarga los modelos, texturas y el cielo de Poly Haven (CC0) que usan kit.py, props.py y mapas.py. Destino: $PH."""
import json, os, urllib.request as u
from concurrent.futures import ThreadPoolExecutor
PH=os.environ.get('PH','/home/claude/ph'); H={'User-Agent':'gaslands-foundry-assets/1.0'}
MODELOS=['Barrel_01', 'Barrel_02', 'ammo_box', 'barrel_03', 'food_apple_01', 'food_pears_asian_01', 'food_pomegranate_01', 'lemon', 'metal_jerrycan', 'metal_jerrycan_green', 'namaqualand_boulder_02', 'namaqualand_boulder_03', 'namaqualand_boulder_05', 'old_military_crate', 'old_tyre', 'rock_07', 'rock_09', 'wooden_crate_01', 'wooden_crate_02']
TEX_1K=['corrugated_iron_02', 'aerial_asphalt_01', 'aerial_sand', 'asphalt_02', 'brown_leather', 'dirt_aerial_02', 'fabric_leather_01', 'green_metal_rust', 'metal_plate', 'mud_cracked_dry_03', 'red_laterite_soil_stones', 'rubble', 'rust_coarse_01', 'rusty_metal', 'rusty_metal_02', 'rusty_metal_04', 'sandy_gravel_02', 'weathered_brown_planks']
TEX_2K=['dirt_aerial_03', ]
def get(url): return u.urlopen(u.Request(url,headers=H),timeout=90).read()
def files(i): return json.loads(get(f'https://api.polyhaven.com/files/{i}'))
def save(url,p):
    p=f'{PH}/{p}'
    if not os.path.exists(p): os.makedirs(os.path.dirname(p),exist_ok=True); d=get(url); open(p,'wb').write(d)
def modelo(i):
    f=files(i)['gltf']['1k']['gltf']; save(f['url'],f'm/{i}/{i}.gltf')
    for k,v in f['include'].items(): save(v['url'],f'm/{i}/{k}')
def textura(a):
    i,r=a; F=files(i)
    for k,n in(('Diffuse','d'),('Rough','r'),('Displacement','h')):
        if k in F: save(F[k][r]['jpg']['url'],f't/{i}_{n}.jpg')
if __name__=='__main__':
    with ThreadPoolExecutor(8) as p: list(p.map(modelo,MODELOS)); list(p.map(textura,[(t,'1k') for t in TEX_1K]+[(t,'2k') for t in TEX_2K]))
    save(files('goegap')['hdri']['2k']['hdr']['url'],'h/goegap.hdr')
