// Local labels are independent of the main webview's translation observer.
// Keep model text out of this table and out of HTML.
const strings = {
  desktop: ['Desktop companion','Compañera de escritorio','デスクトップの仲間','Companhia no desktop'],
  start: ['Put on desktop','Mostrar en el escritorio','デスクトップに表示','Colocar no desktop'],
  off: ['Off','Apagada','オフ','Desligada'],
  on: ['On desktop','En el escritorio','表示中','Na mesa'],
  pause: ['Pause','Pausar','一時停止','Pausar'],
  paused: ['Paused','En pausa','停止中','Pausada'],
  resume: ['Resume','Reanudar','再開','Retomar'],
  exit: ['Turn off','Apagar','終了','Desligar'],
  close: ['Close','Cerrar','閉じる','Fechar'],
  tip: ['Click to chat. Drag and release to toss Osage. Right-click for quick actions.','Haz clic para hablar. Arrastra y suelta para lanzar a Osage. Clic derecho para ver acciones.','クリックで会話、ドラッグして離すと投げられます。右クリックでメニューを表示します。','Clique para conversar. Arraste e solte para lançar a Osage. Botão direito para ver ações.'],
  intro: ['Osage stays by your side even when you minimize the chat.','Osage te acompaña aunque minimices el chat.','チャットを最小化しても、そばにいます。','A Osage faz companhia mesmo com o chat minimizado.'],
  roam: ['Roam freely','Pasear libremente','お散歩','Passear livremente'],
  gravity: ['Gravity','Gravedad','重力','Gravidade'],
  size: ['Size','Tamaño','サイズ','Tamanho'],
  jump: ['Fly','Volar','飛ぶ','Voar'],
  spin: ['Spin','Girar','回転','Girar'],
  display: ['Next display','Siguiente pantalla','次の画面','Próximo monitor'],
  talk: ['Chat','Chat','会話','Conversa'],
  settings: ['Behavior','Comportamiento','動作','Comportamento'],
  draw: ['Draw','Dibujar','描く','Desenhar'],
  notebook: ['Sketchbook','Cuaderno','スケッチブック','Caderno'],
  again: ['Draw again','Redibujar','もう一度','Desenhar de novo'],
  next: ['Another sketch','Otro dibujo','次の絵','Outro desenho'],
  sketch: ['Occasional sketches','Dibujos ocasionales','時々絵を描く','Desenhos ocasionais'],
  say: ['Say hello','Saludar','あいさつ','Puxar assunto'],
  frequency: ['Little surprises','Pequeñas sorpresas','ちょっとした遊び','Surpresinhas'],
  quieta: ['Only on request','Solo cuando lo pida','リクエスト時のみ','Só quando eu pedir'],
  curiosa: ['Occasionally','De vez en cuando','たまに','De vez em quando'],
  travessa: ['Often','A menudo','よく','Com frequência'],
  private: ['Greetings and sketches run locally. Osage never captures your screen.','Los saludos y dibujos son locales. Osage nunca captura tu pantalla.','あいさつと絵は端末内で生成します。画面は撮影しません。','Saudações e desenhos são locais. A Osage não captura sua tela.'],
  mirror: ['Show main chat replies on desktop','Mostrar respuestas del chat en el escritorio','メインチャットの返信も表示','Mostrar respostas do chat no desktop'],
  session: ['Uses your current chat and model.','Usa tu chat y modelo actuales.','現在のチャットとモデルを使います。','Usa o chat e o modelo atuais.'],
  prompt: ['Message Osage…','Escribe a Osage…','Osage にメッセージ…','Falar com a Osage…'],
  send: ['Send','Enviar','送信','Enviar'],
  busy: ['Thinking…','Pensando…','考え中…','Pensando…'],
  failed: ['Couldn’t send. Check the main chat.','No se pudo enviar. Revisa el chat principal.','送信できません。メインチャットを確認してください。','Não consegui enviar. Confira o chat principal.'],
  unavailable: ['Couldn’t update the companion. Try again.','No se pudo actualizar a Osage. Vuelve a intentarlo.','更新できませんでした。もう一度お試しください。','Não consegui atualizar a Osage. Tente de novo.'],
  stage: ['On Wayland, Osage moves inside a small window. Drag its top edge to move it.','En Wayland, Osage se mueve en una ventana pequeña. Arrástrala desde arriba.','Wayland では小さなウィンドウ内で動きます。上端をドラッグして移動できます。','No Wayland, a Osage se move numa janela pequena. Arraste pela borda superior para mudar de lugar.'],
  hello: ['Hi! What are you working on?','¡Hola! ¿En qué estás trabajando?','やっほー！今何してる？','Oi! No que você está trabalhando?'],
  song: ['Which song suits today?','¿Qué canción le va bien a este día?','今日の気分に合う曲は？','Que música combina com hoje?'],
  wish: ['A shooting star! Make a wish.','¡Una estrella fugaz! Pide un deseo.','流れ星だ！願い事をして。','Uma estrela cadente! Faz um pedido.'],
  break: ['Time for a little stretch together?','¿Nos estiramos un poco?','一緒に伸びをしない？','Vamos nos espreguiçar um pouquinho?'],
  idea: ['What should I draw next?','¿Qué dibujo ahora?','次は何を描こうかな？','O que eu desenho agora?'],
  surprise: ['Surprise me','Sorpresa','おまかせ','Surpresa'],
  cat: ['Cat','Gato','猫','Gato'],
  osage: ['Self-portrait','Autorretrato','自画像','Autorretrato'],
  rain: ['Umbrella','Paraguas','傘','Guarda-chuva'],
  moon: ['Moon','Luna','月','Lua'],
  star: ['Star','Estrella','星','Estrela'],
  heart: ['Heart','Corazón','ハート','Coração'],
  flower: ['Flower','Flor','花','Flor'],
  plane: ['Paper plane','Avión de papel','紙飛行機','Avião de papel'],
  rocket: ['Rocket','Cohete','ロケット','Foguete'],
  hill: ['Mountains','Montañas','山','Montanhas'],
  note: ['Music','Música','音楽','Música'],
  home: ['House','Casa','家','Casa']
};

const names = {
  cat: 'cat|kitten|kitty|gat[oa]|gatit[oa]|gatinh[oa]|猫|ねこ|ネコ',
  osage: 'osage|yourself|self portrait|autorretrato|voce|自画像|オサゲ',
  rain: 'umbrella|rain|chuva|guarda chuva|paraguas|lluvia|傘|雨',
  moon: 'moon|lua|luna|月',
  star: 'star|estrela|estrella|星',
  heart: 'heart|coracao|corazon|ハート|心',
  flower: 'flower|rose|flor|rosa|花',
  plane: 'paper plane|plane|avi(?:ao|on)(?: de papel)?|紙飛行機',
  rocket: 'rocket|foguete|cohete|ロケット',
  hill: 'mountains?|montanhas?|montanas?|山',
  note: 'music|musica|notes?|notas? musicais|音符|音楽',
  home: 'house|home|casa|casinha|家',
  surprise: 'something|anything|surprise|surpresa|sorpresa|algo|qualquer coisa|何か'
};

export const themes = Object.keys(names);
export function t(lang,key) {
  const labels = strings[key];
  return labels?.[['en','es','ja','pt-BR'].indexOf(lang)] || labels?.[0] || key;
}

export function drawingRequest(input) {
  const text = input.trim().toLowerCase().replace(/[.!。！?？]+$/u,'')
    .replace(/[áãâà]/g,'a').replace(/[í]/g,'i').replace(/[êé]/g,'e')
    .replace(/[óõô]/g,'o').replace(/[ú]/g,'u').replace(/ç/g,'c').replace(/ñ/g,'n')
    .replace(/-/g,' ').replace(/^(?:osage|オサゲ)[,、 ]*/,'');
  const match = text.match(/^(?:please |por favor )?(?:draw|sketch|desenh[ae]|rabisc[ae]|dibuja)(?: (?:me |pra mim |para mim )?(?:(?:a|an|the|um|uma|un|una|o|el|la) )?(.+?))?(?:,? (?:please|por favor))?$/)
    || text.match(/^(.*?)(?:を)?(?:描いて|かいて|描いてください)$/);
  if (!match) return null;
  if (!match[1]) return 'surprise';
  return themes.find(key=>new RegExp('^(?:'+names[key]+')$','u').test(match[1])) || null;
}
