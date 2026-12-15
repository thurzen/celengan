// Vehicles for the fuel log: brands and models sold in Indonesia, each with a body shape, and a flat side view
// drawn per body shape (our own drawing, no maker's artwork).
const M = (brand, kind, list) => list.split(';').flatMap((g) => { const [body, names] = g.split(':'); return names.split(',').map((model) => ({ brand, kind, body: body.trim(), model: model.trim() })); });

export const MODELS = [
  ...M('Honda', 'motor', 'matic:BeAT,BeAT Street,Scoopy,Genio,Vario 125,Vario 160,Stylo 160;maxi:PCX 160,ADV 160,Forza;bebek:Revo,Supra X 125,Supra GTR 150;naked:CB150 Verza,CB150R;sport:CBR150R,CBR250RR;trail:CRF150L,CRF250 Rally'),
  ...M('Yamaha', 'motor', 'matic:Mio M3,Gear 125,FreeGo,Fazzio,Grand Filano,X-Ride;maxi:NMAX,Aerox,Lexi,XMAX;bebek:Vega Force,Jupiter Z1,MX King;naked:Vixion,MT-15,XSR 155;sport:R15,R25;trail:WR155R'),
  ...M('Suzuki', 'motor', 'matic:Nex II,Address;maxi:Burgman Street;bebek:Smash,Satria F150;naked:GSX-S150;sport:GSX-R150'),
  ...M('Kawasaki', 'motor', 'naked:W175,Z250;sport:Ninja 250,Ninja ZX-25R;trail:KLX 150,KLX 230'),
  ...M('Vespa', 'motor', 'matic:LX,S,Primavera,Sprint,GTS'),
  ...M('Toyota', 'mobil', 'hatch:Agya,Yaris;mpv:Avanza,Veloz,Calya,Innova Reborn,Innova Zenix,Voxy,Alphard;suv:Raize,Rush,Yaris Cross,Corolla Cross,Fortuner;sedan:Vios,Corolla Altis,Camry;pickup:Hilux'),
  ...M('Daihatsu', 'mobil', 'hatch:Ayla,Sirion;mpv:Xenia,Sigra,Luxio,Gran Max;suv:Rocky,Terios'),
  ...M('Honda', 'mobil', 'hatch:Brio,Jazz,City Hatchback;mpv:Mobilio,Freed;suv:WR-V,BR-V,HR-V,CR-V;sedan:City,Civic,Accord'),
  ...M('Mitsubishi', 'mobil', 'mpv:Xpander;suv:Xforce,Xpander Cross,Pajero Sport;pickup:Triton,L300'),
  ...M('Suzuki', 'mobil', 'hatch:Karimun Wagon R,Ignis,S-Presso,Baleno,Swift;mpv:Ertiga,APV;suv:XL7,Jimny,Grand Vitara;pickup:Carry'),
  ...M('Hyundai', 'mobil', 'mpv:Stargazer,Staria;suv:Creta,Santa Fe,Palisade,Tucson'),
  ...M('Nissan', 'mobil', 'hatch:March;mpv:Livina,Serena;suv:Magnite,Kicks,X-Trail;pickup:Navara'),
  ...M('Mazda', 'mobil', 'hatch:Mazda2,Mazda3 Hatchback;suv:CX-3,CX-30,CX-5;sedan:Mazda3'),
  ...M('Wuling', 'mobil', 'mpv:Confero,Cortez;suv:Almaz,Alvez'),
  ...M('Kia', 'mobil', 'mpv:Carens,Carnival;suv:Sonet,Seltos'),
];
export const brandsOf = (kind) => [...new Set(MODELS.filter((m) => m.kind === kind).map((m) => m.brand))];
export const BODIES = {
  motor: [['matic', 'Matic'], ['maxi', 'Maxi'], ['bebek', 'Bebek'], ['naked', 'Naked'], ['sport', 'Sport'], ['trail', 'Trail']],
  mobil: [['hatch', 'Hatchback'], ['mpv', 'MPV'], ['suv', 'SUV'], ['sedan', 'Sedan'], ['pickup', 'Pickup']],
};
export const VEHICLE_COLORS = ['#e9ebef', '#8d95a3', '#e0574f', '#e59a3c', '#4e9e73', '#4a86d8', '#7c6bd6', '#3c414d'];
export const bodyOf = (v) => v?.body || (v?.kind === 'mobil' ? 'mpv' : 'matic');

const TYRE = '#343a45', RIM = '#b4bbc7', METAL = '#6c7482', SEAT = '#23262d';

function Wheel({ x, y, r, car }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={TYRE} />
      <circle cx={x} cy={y} r={r * (car ? 0.62 : 0.7)} fill={car ? RIM : 'none'} stroke={car ? 'none' : RIM} strokeWidth={car ? 0 : 2} />
      {car ? <circle cx={x} cy={y} r={r * 0.24} fill="#343a45" /> : <><path d={`M${x - r * 0.68},${y} H${x + r * 0.68} M${x},${y - r * 0.68} V${y + r * 0.68}`} stroke={RIM} strokeWidth="1.6" /><circle cx={x} cy={y} r={r * 0.2} fill={RIM} /></>}
    </g>
  );
}

// cars face left; [body, windows, wheel x front, wheel x rear, wheel y, wheel r, side line]
const CARS = {
  hatch: ['M20 76 Q13 76 13 68 C12 58 18 53 36 50 L63 30 Q70 24 82 24 L132 24 Q146 24 154 34 L168 51 Q184 54 186 64 L186 70 Q186 76 179 76 Z', 'M50 49 L70 33 Q73 31 78 31 L96 31 L96 49 Z M101 31 L131 31 Q141 31 147 38 L154 49 L101 49 Z', 47, 150, 75, 14, 'M16 62 H184'],
  mpv: ['M17 76 Q10 76 10 68 C9 58 14 53 31 50 L56 27 Q63 20 76 20 L160 20 Q174 20 179 32 L188 55 Q190 62 190 69 Q190 76 183 76 Z', 'M44 48 L64 30 Q67 27 73 27 L90 27 L90 48 Z M95 27 L133 27 L133 48 L95 48 Z M138 27 L159 27 Q167 27 170 34 L176 48 L138 48 Z', 45, 154, 75, 14, 'M14 61 H188'],
  suv: ['M16 73 Q9 73 9 65 L11 51 Q13 45 26 44 L50 42 L67 21 Q71 16 81 16 L160 16 Q173 16 178 27 L187 46 Q191 56 191 65 Q191 73 184 73 Z', 'M59 41 L73 25 Q75 23 80 23 L95 23 L95 41 Z M100 23 L136 23 L136 41 L100 41 Z M141 23 L159 23 Q168 23 171 30 L176 41 L141 41 Z', 45, 155, 72, 17, 'M12 56 H190'],
  sedan: ['M14 76 Q7 76 7 68 C7 60 13 56 32 53 L57 50 L79 32 Q86 26 98 26 L120 26 Q133 26 143 35 L160 50 L182 54 Q193 57 193 67 Q193 76 185 76 Z', 'M68 50 L85 36 Q89 33 96 33 L105 33 L105 50 Z M110 33 L119 33 Q129 33 136 39 L148 50 L110 50 Z', 45, 155, 75, 14, 'M12 63 H190'],
  pickup: ['M14 73 Q7 73 7 65 L9 52 Q11 47 24 46 L45 44 L61 24 Q65 19 74 19 L101 19 Q110 19 112 28 L115 45 L190 45 Q193 45 193 49 L192 66 Q191 73 185 73 Z', 'M54 43 L67 28 Q69 26 74 26 L82 26 L82 43 Z M87 26 L99 26 Q104 26 105 31 L107 43 L87 43 Z', 43, 154, 72, 16, 'M118 53 H190'],
};

// motorcycles face left, drawn in layers: frame parts, painted body, seat, details
const BIKES = {
  matic: {
    r: 15, f: 45, b: 154, y: 72,
    under: <><path d="M46 71 L63 27" stroke={METAL} strokeWidth="5" /><path d="M128 70 H154" stroke={METAL} strokeWidth="11" /></>,
    body: 'M55 33 Q58 22 68 23 Q76 25 77 36 Q77 52 86 60 L108 60 Q112 46 122 43 L172 40 Q185 40 181 48 Q174 60 156 62 L136 63 Q124 74 110 74 L84 74 Q66 72 61 56 Z',
    fender: 'M27 64 Q35 50 50 53 Q60 55 62 65 Q46 56 27 64 Z',
    seat: 'M112 44 Q116 34 130 34 L168 34 Q179 34 179 40 L122 45 Z', bar: 'M60 20 L79 15', lamp: [58, 30, 3.6],
  },
  maxi: {
    r: 16, f: 43, b: 156, y: 71,
    under: <><path d="M44 70 L58 36" stroke={METAL} strokeWidth="6" /><path d="M128 70 H156" stroke={METAL} strokeWidth="12" /><path d="M58 31 L68 7 Q74 8 76 14 L80 29 Z" fill="#9fb0c4" opacity=".55" /></>,
    body: 'M38 47 Q44 33 62 28 L80 27 Q86 36 88 47 Q96 52 106 46 Q112 38 124 39 L176 33 Q192 32 186 42 Q178 56 160 61 L140 64 Q128 75 110 75 L82 75 Q62 72 56 55 L38 51 Z',
    fender: 'M25 62 Q34 50 47 52 Q58 54 60 64 Q44 56 25 62 Z',
    seat: 'M104 45 Q110 33 124 33 L146 32 Q150 27 160 27 L178 27 Q186 28 183 33 L128 42 Z', bar: 'M66 24 L86 19', lamp: [46, 43, 3.4],
  },
  bebek: {
    r: 17, f: 42, b: 157, y: 69,
    under: <><path d="M43 69 L64 24" stroke={METAL} strokeWidth="4.5" /><path d="M108 68 H157" stroke={METAL} strokeWidth="4" /><path d="M92 54 H118 V70 H92 Z" fill={METAL} /></>,
    body: 'M56 31 Q60 20 70 21 Q77 24 76 34 Q74 46 84 50 Q96 53 106 46 L124 40 L168 37 Q184 35 180 42 Q170 53 148 55 L122 56 Q106 60 90 60 L80 70 Q68 70 64 54 Z',
    fender: 'M23 60 Q32 46 46 49 Q57 51 60 62 Q42 52 23 60 Z',
    seat: 'M106 44 Q112 34 126 34 L170 31 Q180 31 178 37 L126 41 Z', bar: 'M62 18 L80 14', lamp: [58, 27, 3.6],
  },
  naked: {
    r: 18, f: 41, b: 158, y: 68,
    under: <><path d="M42 68 L65 28" stroke={METAL} strokeWidth="5.5" /><path d="M112 62 L158 68" stroke={METAL} strokeWidth="5" /><path d="M78 46 L120 44 L118 70 L86 72 Z" fill={METAL} /><path d="M112 72 L150 76" stroke={RIM} strokeWidth="5" /></>,
    body: 'M70 38 Q76 24 94 24 L112 25 Q122 28 122 38 L116 44 L82 47 Q72 46 70 38 Z M120 42 L156 35 L180 29 Q184 30 180 35 L160 45 L124 49 Z',
    fender: 'M24 54 Q33 43 46 46 Q56 49 59 59 Q42 48 24 54 Z',
    seat: 'M112 36 Q118 31 130 33 L152 31 L176 25 Q180 27 176 30 L156 37 L122 42 Z', bar: 'M64 22 L86 17', lamp: [59, 33, 6],
  },
  sport: {
    r: 18, f: 41, b: 158, y: 68,
    under: <><path d="M42 68 L63 36" stroke={METAL} strokeWidth="5.5" /><path d="M112 62 L158 68" stroke={METAL} strokeWidth="5" /><path d="M112 72 L148 72" stroke={RIM} strokeWidth="6" /><path d="M56 31 Q62 17 74 17 L82 27 Z" fill="#9fb0c4" opacity=".55" /></>,
    body: 'M41 41 Q50 30 70 26 L84 26 Q92 21 106 24 Q118 28 120 38 L140 34 L180 20 Q185 20 181 26 L160 41 L124 47 Q122 62 112 72 L78 74 Q66 70 62 54 L44 46 Z',
    fender: 'M24 54 Q33 43 46 46 Q56 49 59 59 Q42 48 24 54 Z',
    seat: 'M114 32 Q120 28 132 31 L152 26 L172 18 Q176 20 172 23 L150 34 L122 39 Z', bar: 'M70 26 L82 24', lamp: [48, 40, 3.2],
  },
  trail: {
    r: 19, f: 39, b: 160, y: 67,
    under: <><path d="M40 67 L66 20" stroke={METAL} strokeWidth="5.5" /><path d="M110 60 L160 67" stroke={METAL} strokeWidth="5" /><path d="M84 44 L118 42 L114 66 L90 66 Z" fill={METAL} /></>,
    body: 'M66 27 L80 25 Q88 32 100 31 L112 35 Q104 46 92 54 Q80 46 72 38 Z M126 37 L176 24 Q186 22 183 27 L150 41 L128 45 Z',
    fender: 'M19 40 Q36 30 60 34 L66 40 Q42 37 19 40 Z',
    seat: 'M96 30 Q110 29 128 32 L170 22 Q174 24 170 27 L132 38 L108 37 Z', bar: 'M60 15 L82 12', lamp: [62, 25, 3.8],
  },
};

export function VehicleArt({ v, className = '' }) {
  const body = bodyOf(v), color = v?.color || (v?.kind === 'mobil' ? '#4a86d8' : '#e0574f');
  const label = [v?.brand, v?.model].filter(Boolean).join(' ') || v?.name || 'Kendaraan';
  const car = CARS[body];
  const b = BIKES[body] || BIKES.matic;
  return (
    <svg viewBox="0 4 200 88" className={'veh-art ' + className} role="img" aria-label={'Gambar ' + label}>
      <ellipse cx="100" cy="89" rx="88" ry="2.6" fill="#000" opacity=".28" />
      {car ? (
        <>
          <path d={car[0]} fill={color} />
          <path d={car[0]} fill="#000" opacity=".16" style={{ clipPath: 'inset(68% 0 0 0)' }} />
          <path d={car[1]} fill="#1d222b" /><path d={car[1]} fill="#9fc0e8" opacity=".28" />
          <path d={car[6]} stroke="#000" strokeWidth="1.4" opacity=".2" />
          <path d="M13 60 h9" stroke="#fff6cf" strokeWidth="4" strokeLinecap="round" transform={body === 'suv' || body === 'pickup' ? 'translate(1 -7)' : body === 'sedan' ? 'translate(-2 3)' : ''} />
          <path d="M182 60 h5" stroke="#ff6a5e" strokeWidth="4" strokeLinecap="round" transform={body === 'suv' || body === 'pickup' ? 'translate(2 -6)' : body === 'sedan' ? 'translate(3 3)' : body === 'hatch' ? 'translate(-3 2)' : ''} />
          <circle cx={car[2]} cy={car[4]} r={car[5] + 3} fill="#0c0d10" opacity=".75" /><circle cx={car[3]} cy={car[4]} r={car[5] + 3} fill="#0c0d10" opacity=".75" />
          <Wheel x={car[2]} y={car[4]} r={car[5]} car /><Wheel x={car[3]} y={car[4]} r={car[5]} car />
        </>
      ) : (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <Wheel x={b.f} y={b.y} r={b.r} /><Wheel x={b.b} y={b.y} r={b.r} />
          {b.under}
          <path d={b.bar} stroke={SEAT} strokeWidth="4.5" />
          <path d={b.fender} fill={color} /><path d={b.body} fill={color} />
          <path d={b.body} fill="#000" opacity=".15" style={{ clipPath: 'inset(58% 0 0 0)' }} />
          <path d={b.seat} fill={SEAT} stroke="rgba(255,255,255,.14)" strokeWidth=".8" />
          <circle cx={b.lamp[0]} cy={b.lamp[1]} r={b.lamp[2]} fill="#fff6cf" />
        </g>
      )}
    </svg>
  );
}
