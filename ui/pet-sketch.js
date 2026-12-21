// A stroke at a time, with an ink tip following the length of the active path.
// All vector data comes from this file. No model-generated markup is rendered.
const star='M0 -9 L2 -2 9 0 2 2 0 9 -2 2 -9 0 -2 -2Z';
const ink={
  cat:[
    'M48 62 Q45 42 53 17 L85 36 Q104 32 122 36 L150 17 Q157 31 152 59 C181 115 129 120 99 120 S22 107 48 62Z',
    'M56 46 L58 30 72 41 M132 41 L145 30 146 47',
    'M70 76 Q77 86 84 76 M115 76 Q122 86 129 75',
    'M96 84 L103 84 100 88 Z M100 88 Q95 98 89 91 M100 88 Q104 98 111 91',
    'M38 79 L14 73 M40 89 L13 92 M159 78 L182 72 M159 89 L186 91'
  ],
  osage:[
    'M50 66 Q34 14 97 12 Q164 10 151 72 L144 90 Q100 127 54 90Z',
    'M49 69 L63 47 65 61 83 40 84 58 104 36 109 58 124 43 138 66 141 55 150 67',
    'M47 32 C25 20 18 81 24 107 L40 97 Q32 59 49 47 M151 31 Q184 9 178 109 L160 96 Q170 60 152 50',
    'M45 36 L38 18 51 25 63 16 59 34Z M144 33 L141 17 154 25 168 17 161 36Z',
    'M73 70 L75 82 M124 70 L123 82 M94 87 Q100 94 106 87 M80 106 L73 125 H128 L119 105'
  ],
  rain:[
    'M24 76 C28 6 166 2 176 77 Q157 63 139 78 Q122 62 100 78 Q80 63 60 78 Q45 63 24 76Z',
    'M60 78 Q61 39 99 23 Q134 33 139 78 M99 14 L101 110 C100 134 74 123 81 110',
    'M30 12 L24 25 M53 6 L49 15 M158 11 L153 22 M182 27 L176 42 M45 97 L40 110 M151 95 L146 108'
  ],
  moon:['M112 11 C20 4 33 137 114 118 Q146 110 154 81 C81 109 65 32 112 11Z','M68 69 Q75 76 81 68 M76 88 Q83 92 88 85'],
  heart:['M100 119 C66 92 22 66 40 33 Q62 3 99 39 C137 -4 183 36 156 68 Q129 103 100 119Z','M54 47 Q57 32 72 34','M78 59 V67 M122 59 V67 M92 71 Q100 83 108 71'],
  star:['M101 8 L120 47 L163 53 L130 83 L140 124 L100 102 L61 124 L68 83 L37 53 L81 47Z','M83 62 V69 M115 62 V69 M94 76 Q100 81 106 76'],
  flower:['M97 42 C83 11 117 2 113 38 C142 12 159 51 121 55 C160 62 131 92 110 70 C124 105 77 104 91 70 C65 95 43 60 78 54 C41 36 81 17 91 44Z','M86 55 A14 14 0 1 0 114 55 A14 14 0 1 0 86 55','M101 94 Q106 109 98 129 M102 121 Q128 97 140 101 Q130 119 102 121 M101 116 Q85 97 66 99 Q71 113 101 116'],
  plane:['M26 51 L174 13 114 113 84 81 57 97 61 69Z','M61 69 L174 13 76 76 57 97 M75 75 L85 82','M9 117 Q28 126 39 108'],
  rocket:['M81 85 C75 35 98 10 101 7 Q128 31 120 85Z','M81 59 Q58 68 58 98 L81 84 M122 59 Q145 67 143 97 L119 85','M90 47 A11 11 0 1 0 112 47 A11 11 0 1 0 90 47 M89 26 H113','M88 90 Q89 110 101 126 Q113 107 112 90 M97 91 L101 106 105 91'],
  hill:['M10 109 L64 31 92 66 M57 109 L121 15 188 109 Z M44 109 H11','M98 50 L113 42 122 52 130 43 147 54 M50 53 L60 49 70 55 77 48','M155 28 A13 13 0 1 0 181 28 A13 13 0 1 0 155 28 M69 119 H134 M92 126 H117'],
  note:['M72 97 L72 34 147 13 147 75','M72 97 C68 71 21 100 39 113 Q61 125 72 97 M147 75 C142 55 99 78 112 92 Q136 107 147 75','M73 53 L146 32 M77 43 L142 24'],
  home:['M27 67 L102 12 173 65 158 65 158 119 43 119 43 66Z','M45 66 L102 25 158 65 M132 35 V15 H146 V45','M88 118 V77 H115 V118 M108 100 h1','M55 77 H78 V99 H55Z M66 77 V99 M55 88 H78 M126 78 H146 V99 H126Z M136 78 V99 M126 88 H146']
};

export function sketch(svg,theme,reduced){
  const paths=Object.hasOwn(ink,theme)?ink[theme]:ink.cat;
  trace(svg,paths.map(d=>({d})),reduced,true);
}

export function trace(svg,paths,reduced,stars=false){
  const colors={paper:'#fff9ed',ink:'#222',shade:'#bbb8b4',accent:'#d48657'};
  const node=name=>document.createElementNS('http://www.w3.org/2000/svg',name);
  svg.replaceChildren();
  let delay=0;
  const tip=node('circle');
  tip.setAttribute('r',3.5);
  const timeline=[];
  const layers=stars?[...paths,{d:star},{d:star}]:paths;
  for(const [i,layer] of layers.entries()){
    const path=node('path');
    path.setAttribute('d',layer.d);
    if(layer.width)path.style.strokeWidth=layer.width;
    if(layer.dot)path.style.stroke='none';
    const fill=colors[layer.fill]||'none';
    path.style.fill=reduced?fill:'none';
    const offset=i===paths.length?[18,49]:i>paths.length?[178,113]:[0,0];
    if(i>=paths.length)path.setAttribute('transform','translate('+offset.join(' ')+')');
    svg.append(path);
    const length=path.getTotalLength();
    if(reduced)continue;
    path.style.strokeDasharray=length+' '+length;
    path.style.strokeDashoffset=length;
    const duration=stars?length*3.7:Math.min(520,Math.max(45,length*1.65));
    timeline.push({path,length,delay,duration,offset,fill});
    delay+=duration+80;
  }
  if(reduced)return;
  svg.append(tip);
  let frame=0;
  const start=performance.now();
  function tick(now){
    if(!tip.isConnected)return;
    const segment=timeline[frame];
    if(!segment){tip.remove();return;}
    const {path,length,delay,duration,offset}=segment;
    const distance=length*Math.min(1,Math.max(0,(now-start-delay)/duration));
    path.style.strokeDashoffset=length-distance;
    const p=path.getPointAtLength(distance);
    tip.setAttribute('cx',p.x+offset[0]);
    tip.setAttribute('cy',p.y+offset[1]);
    if(distance>=length){path.style.fill=segment.fill;frame++;}
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
