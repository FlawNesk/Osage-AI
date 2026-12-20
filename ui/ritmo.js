/* Relógio do palco em milissegundos. O áudio dá os ataques, a tela interpola as poses. */
class RitmoOrquestra {
  constructor(){
    this.ultimo=null;
    this.recebido=-Infinity;
    this.dados={};
    this.vistos={};
    this.gestos=[];
    this.pistas={};
    this.articulacao={};
    this.picos={};
    this.bandas=[0,0,0];
    this.energia=0;
    this.fase=0;
    this.periodo=560;
    this.marca=-Infinity;
    this.acento=0;
    this.frase=0;
    this.balanco=0;
    this.notaPendente='';
    this.repouso=true;
    this.ultimoGrave=-Infinity;
    this.rajada=this.sequencia=0;
    this.voo=0;
  }

  receber(d,t,viagem=0){
    this.dados=d;
    if(d.estado!=='som') return;
    const atraso=Math.max(0,(d.atraso||0)+viagem);
    this.recebido=t-atraso;
    this.repouso=false;
    const intervalo=d.periodo||(d.bpm?60000/d.bpm:560);
    for(const [nome,[id,peso]] of Object.entries(d.pulsos)){
      const idade=(d.quadro-id)*20+atraso;
      if(idade>115||idade<0) continue;
      if(this.vistos[nome]===id){
        const gesto=this.gestos.find(g=>g.nome===nome&&g.id===id);
        if(gesto) gesto.peso=Math.max(gesto.peso,peso);
        continue;
      }
      this.vistos[nome]=id;
      const inicio=t-idade;
      if(nome==='bumbo'){
        const espaco=inicio-this.ultimoGrave;
        this.sequencia=espaco>=75&&espaco<=252&&peso>.23?this.sequencia+1:0;
        this.rajada=this.sequencia>=2?espaco:0;
        this.ultimoGrave=inicio;
        // Aterrisar rapidamente quando o baixo vira uma sequência de subdivisões.
        if(this.rajada) for(const g of this.gestos){
          if(g.nome==='bumbo') g.duracao=Math.min(g.duracao,inicio-g.inicio+12);
        }
      }
      const duracao=nome==='bumbo'?(this.rajada?Math.max(64,this.rajada*.79):Math.min(445,Math.max(190,intervalo*.68))):
        nome==='caixa'?185:nome==='pratos'?124:240;
      this.gestos.push({nome,id,inicio,duracao,peso});
      if(nome==='bumbo'||(nome==='caixa'&&inicio-this.marca>intervalo*1.3)){
        this.marca=inicio;
      }
      if(peso>.46&&(nome==='bumbo'||nome==='caixa')) this.notaPendente=nome;
    }
  }

  avancar(t){
    const dt=this.ultimo===null?16:Math.min(64,Math.max(0,t-this.ultimo));
    this.ultimo=t;
    const d=this.dados;
    const ativo=d.estado==='som'&&t-this.recebido<115;
    const partes=ativo?d.partes:{};
    const ajustar=(v,alvo,ataque,volta)=>v+(alvo-v)*(1-Math.exp(-dt/(alvo>v?ataque:volta)));
    this.energia=ajustar(this.energia,ativo?d.energia:0,32,ativo?108:42);
    for(let i=0;i<3;i++) this.bandas[i]=ajustar(this.bandas[i],ativo?d.bandas[i]:0,26,ativo?95:42);

    // Sobrepor arcos preserva a altura anterior quando chega outro toque no ar.
    const arcos={};
    this.gestos=this.gestos.filter(g=>{
      const idade=Math.max(0,t-g.inicio);
      if(idade>=g.duracao||!ativo) return false;
      const topo=Math.min(35,g.duracao*.26);
      const arco=idade<topo?Math.sin(Math.PI*.5*idade/topo):
        .5+.5*Math.cos(Math.PI*(idade-topo)/(g.duracao-topo));
      arcos[g.nome]=Math.max(arcos[g.nome]||0,arco*g.peso);
      return true;
    });
    const p=this.picos;
    for(const nome of ['bumbo','caixa','pratos','esquerda','direita']){
      const rapido=nome==='bumbo'&&this.rajada&&t-this.ultimoGrave<260;
      p[nome]=ajustar(p[nome]||0,arcos[nome]||0,rapido?8:13,ativo?(rapido?11:24):37);
    }
    const s=this.pistas;
    const anterior=s.voz||0;
    // A troca de nota inicia uma inflexão. Notas longas sustentam a inclinação
    // e pousam, sem deixar a pelúcia flutuando até o fim do verso.
    for(const [nome,tom] of [['voz','canto'],['melodia','nota'],['baixo',null]]){
      const volume=partes[nome]||0;
      const mudanca=tom?Math.abs((partes[tom]||0)-(s[tom]||0)):0;
      const ataque=Math.max(0,volume-(s[nome]||0));
      const alvo=Math.min(1,2.4*ataque+1.6*volume*mudanca);
      this.articulacao[nome]=ajustar(this.articulacao[nome]||0,alvo,28,ativo?136:46);
    }
    for(const nome of ['baixo','voz','melodia','canto','nota']){
      const altura=nome==='canto'||nome==='nota';
      s[nome]=ajustar(s[nome]||0,partes[nome]||0,altura?86:39,ativo?(altura?86:104):45);
    }
    if(anterior<.48&&s.voz>=.48) this.notaPendente='voz';
    // A fase só modula o balanço. Nenhuma batida é inventada pelo BPM.
    if(ativo) this.periodo=ajustar(this.periodo,d.periodo||(d.bpm?60000/d.bpm:560),158,158);
    const desde=t-this.marca;
    const pulso=Math.exp(-Math.max(0,desde/this.periodo-1)*2.6);
    const desvio=pulso?Math.sin(2*(Math.PI*desde/this.periodo-this.fase)):0;
    this.fase+=Math.PI*dt/this.periodo*(.63+.37*pulso+.32*desvio*pulso);
    this.acento=Math.max(p.bumbo,p.caixa*.73,p.pratos*.36);
    this.frase=Math.max(s.voz,s.melodia*.82,s.baixo*.75);
    this.balanco=Math.sin(this.fase)*(.27+.73*pulso);
    // A altura e o início da frase vêm do relógio do áudio. A tela apenas
    // interpola a subida, inclusive se um quadro atrasar na ponte.
    const rajada=this.rajada&&t-this.ultimoGrave<310;
    const levantar=ativo&&partes.aura&&!rajada;
    if(ativo||d.estado!=='som'||t-this.recebido>230){
      this.voo=ajustar(this.voo,levantar?1:0,245,ativo?(rajada?92:195):54);
    }
    this.repouso=!ativo&&t-this.recebido>315;
    return {ativo,dt};
  }

  pose(papel,lado){
    const s=this.pistas,p=this.picos,a=this.articulacao;
    const onda=this.balanco;
    // Os naipes dividem a inclinação da regente, mas só sobem se a parte tocar.
    const juntos=onda*this.frase;
    let x=0,y=0,giro=0;
    switch(papel){
      case 'bumbo':
        y=(this.rajada?19:24)*p.bumbo;
        x=-2*p.bumbo;
        giro=-13*p.bumbo+3*juntos;
        break;
      case 'baixo':
        y=9*a.baixo+5*s.baixo*(Math.abs(onda)+p.bumbo);
        x=4*onda*s.baixo;
        giro=s.baixo*(16*onda+5)-3*juntos;
        break;
      case 'voz':
        y=a.voz*13+s.voz*(4+4*s.canto+4*Math.abs(onda));
        x=s.voz*(5*onda-3*s.canto);
        giro=s.voz*(14*onda-12*s.canto)+2*juntos;
        break;
      case 'melodia':
        y=a.melodia*11+s.melodia*(3+3*s.nota+4*Math.abs(onda));
        x=s.melodia*(4*onda+3*s.nota);
        giro=s.melodia*(12*onda+13*s.nota)+2*juntos;
        break;
      case 'caixa':
        y=16*p.caixa;
        x=-4*p.caixa;
        giro=-19*p.caixa+3*juntos;
        break;
      case 'pratos':
        y=12*p.pratos;
        x=3*p.pratos;
        giro=22*p.pratos+3*juntos;
        break;
      default:
        y=17*p[papel];
        x=lado*3*p[papel];
        giro=lado*15*p[papel]-6*juntos;
    }
    const fila=['bumbo','baixo','melodia','voz','caixa','pratos','esquerda','direita'].indexOf(papel)>>1;
    const ondaAerea=Math.sin(this.fase*1.65+lado*(.45+fila*.48));
    y=y*(1-.42*this.voo)+this.voo*(21+4*ondaAerea);
    x+=this.voo*3*lado*ondaAerea;
    return {x,y,giro};
  }
}
if(typeof module!=='undefined') module.exports=RitmoOrquestra;
