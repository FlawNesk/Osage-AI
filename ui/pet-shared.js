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
  ai: ['Let the model start conversations', 'Dejar que el modelo inicie conversaciones','モデルから話しかける','Deixar o modelo puxar assunto'],
  perch:['Visit window edges','Visitar bordes de ventanas','ウィンドウに乗る','Passear pelas janelas'],
  vision:['Share this monitor with the model','Compartir este monitor con el modelo','この画面をモデルに共有','Compartilhar este monitor com o modelo'],
  nudge:['Let Osage move other windows','Permitir que Osage mueva ventanas','ウィンドウの移動を許可','Permitir que a Osage mova janelas'],
  look:['Comment on screen','Comentar pantalla','画面にひとこと','Comentar tela'],
  sketchScreen:['Sketch screen','Dibujar pantalla','画面を描く','Desenhar tela'],
  imagine:['Draw with AI','Dibujar con IA','AIで描く','Desenhar com IA'],
  change:['Edit sketch','Editar dibujo','絵を修正','Editar desenho'],
  subject:['Describe your idea…','Describe tu idea…','描いてほしいもの…','Descreva sua ideia…'],
  grants:['Windows · Until paused or closed','Windows · Hasta pausar o cerrar','Windows・一時停止または終了まで','Windows · Até pausar ou fechar'],
  private:['Online initiative uses your chat context and provider quota. Screen sharing sends the entire display where Osage is sitting. With both on, she can send screenshots on her own.','La iniciativa en línea usa contexto y cuota. Al compartir, se envía toda la pantalla de Osage. Con ambas opciones puede enviar capturas por su cuenta.','自発的な会話では履歴と利用枠を使います。画面共有では現在のモニター全体を送信します。両方を有効にすると自動で送信することがあります。','A iniciativa online usa o contexto da conversa e a cota do provedor. A visão envia o monitor inteiro onde a Osage está. Com as duas opções ligadas, ela pode enviar capturas por conta própria.'],
  screening:['Provider safety screening is unavailable. Try later. (HTTP 503)','Verificación de seguridad no disponible. Inténtalo más tarde. (HTTP 503)','安全性チェックを利用できません。後でお試しください。 (HTTP 503)','A verificação de segurança do provedor está indisponível. Tente mais tarde. (HTTP 503)'],
  capture:['Could not capture this display. Check the companion monitor.','No se pudo capturar la pantalla. Revisa el monitor de Osage.','画面を取得できません。表示先を確認してください。','A captura falhou. Confira o monitor da pelúcia.'],
  format:['Incomplete or invalid model response. Try again or choose another model.','Respuesta incompleta o no válida. Reintenta o cambia de modelo.','返答が不完全か形式が不正です。再試行するかモデルを変更してください。','Resposta incompleta ou inválida. Tente de novo ou troque o modelo.'],
  timeout:['The model timed out. Try again.','El modelo tardó demasiado. Vuelve a intentarlo.','応答がタイムアウトしました。再試行してください。','O modelo demorou demais. Tente novamente.'],
  cancelled:['Request stopped.','Solicitud cancelada.','リクエストを停止しました。','Pedido interrompido.'],
  credit:['Insufficient credits.','Créditos insuficientes.','残高が不足しています。','Créditos insuficientes.'],
  denied:['Check the companion permissions, model and connection.','Revisa permisos, modelo y conexión.','権限、モデル、接続を確認してください。','Confira as permissões da pelúcia, o modelo e a conexão.'],
  drawing:['Draw something first.','Haz un dibujo primero.','先に絵を描いてください。','Faça um desenho primeiro.'],
  offline:['Connect a model in Settings to draw or use vision.','Conecta un modelo en Ajustes para dibujar o usar la visión.','設定でモデルに接続してください。','Conecte um modelo nas Preferências para desenhar ou usar a visão.'],
  permission:['Enable screen sharing in the companion settings before asking her to look.','Activa compartir pantalla en la configuración de Osage.','先に画面共有を有効にしてください。','Ative o compartilhamento de tela nas opções da pelúcia antes de pedir para ela olhar.'],
  mirror: ['Show main chat replies on desktop','Mostrar respuestas del chat en el escritorio','メインチャットの返信も表示','Mostrar respostas do chat no desktop'],
  session: ['Uses your current chat and model.','Usa tu chat y modelo actuales.','現在のチャットとモデルを使います。','Usa o chat e o modelo atuais.'],
  prompt: ['Message Osage…','Escribe a Osage…','Osage にメッセージ…','Falar com a Osage…'],
  send: ['Send','Enviar','送信','Enviar'],
  busy: ['Thinking…','Pensando…','考え中…','Pensando…'],
  failed: ['Couldn’t send. Check the main chat.','No se pudo enviar. Revisa el chat principal.','送信できません。メインチャットを確認してください。','Não consegui enviar. Confira o chat principal.'],
  auth:['Check your model key and access.','Revisa tu clave y el acceso al modelo.','APIキーとモデルの利用権限を確認してください。','Confira a chave e o acesso ao modelo.'],
  rate:['Provider limit reached. Try later.','Límite del proveedor alcanzado. Inténtalo más tarde.','利用上限に達しました。後でもう一度お試しください。','Limite do provedor atingido. Tente mais tarde.'],
  rejected:['The model rejected the input.','El modelo rechazó la entrada.','モデルが入力を受け付けませんでした。','O modelo recusou o pedido.'],
  model:['Choose a model with vision.','Elige un modelo con visión.','画像対応モデルを選んでください。','Escolha um modelo com visão.'],
  push:['Nudge a window','Mover una ventana','ウィンドウを少し動かす','Empurrar uma janela'],
  noWindow:['No eligible window. Leave space above an unmaximized window.','Deja espacio sobre una ventana sin maximizar.','最大化を解除して上に空間を空けてください。','Deixe espaço acima de uma janela sem maximizar.'],
  unavailable: ['Service unavailable. Try again later.','Servicio no disponible. Inténtalo más tarde.','サービスを利用できません。しばらくしてからお試しください。','Serviço indisponível. Tente novamente mais tarde.'],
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

export function companionError(lang,reason){
  if(reason==='http:503:screening')return t(lang,'screening');
  const code=typeof reason==='string' && /^http:([1-5]\d\d)$/.exec(reason)?.[1];
  if(code){
    const key=({401:'auth',403:'auth',402:'credit',429:'rate',400:'rejected',413:'rejected',422:'rejected',408:'timeout',504:'timeout'})[code]||'unavailable';
    return t(lang,key)+' (HTTP '+code+')';
  }
  if(reason==='vision')return t(lang,'capture');
  return t(lang,['paused','permission','auth','timeout','format','offline','busy','model','drawing','cancelled','unavailable','rate','rejected'].includes(reason)?reason:'failed');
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
