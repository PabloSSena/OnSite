import { useSyncExternalStore } from 'react'

export type Language = 'en' | 'pt-BR'
const storageKey = 'office-language'
const listeners = new Set<() => void>()
export function detectLanguage(saved: string | null, languages: readonly string[]): Language {
  if (saved === 'en' || saved === 'pt-BR') return saved
  return languages[0]?.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en'
}
function initialLanguage(): Language {
  let saved: string | null = null
  try { saved = localStorage.getItem(storageKey) } catch { /* Keep an in-memory preference. */ }
  return detectLanguage(saved, typeof navigator === 'undefined' ? [] : navigator.languages)
}
let language = initialLanguage()
function updateDocument() {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = language
    document.title = translate('Office • our shared workspace', language)
  }
}
export function setLanguage(next: Language) {
  language = next
  try { localStorage.setItem(storageKey, next) } catch { /* Switching still works without storage. */ }
  updateDocument()
  listeners.forEach(listener => listener())
}
const pt: Record<string, string> = {
  'Office • our shared workspace': 'Office • nosso espaço de trabalho',
  'Language': 'Idioma',
  'Offline': 'Desconectado', 'Connecting…': 'Conectando…', 'Live': 'Online',
  'Reconnecting… (room may be full)': 'Reconectando… (a sala pode estar cheia)',
  'Interaction': 'Interação', 'Sip': 'Beber', 'Drop': 'Soltar',
  'Open fridge': 'Abrir geladeira', 'Take a beer': 'Pegar uma cerveja', 'Close fridge': 'Fechar geladeira',
  'Press E to stand up': 'Pressione E para levantar', 'Press E to sit': 'Pressione E para sentar',
  'Press E to sit and claim this desk': 'Pressione E para sentar e reservar esta mesa',
  'Press E to sit at your desk': 'Pressione E para sentar na sua mesa',
  'Press E to sit at {name}\'s desk': 'Pressione E para sentar na mesa de {name}',
  'Game controls': 'Controles do jogo', 'Menu': 'Menu', '{count}/10 people': '{count}/10 pessoas',
  'First-person view': 'Visão em primeira pessoa', 'Customize character': 'Personalizar personagem', 'Leave': 'Sair',
  'Voice chat': 'Conversa por voz', 'Voice: off': 'Voz: desativada', 'Requesting microphone…': 'Solicitando microfone…',
  'Voice: {count} connected · {mic}': 'Voz: {count} conectados · {mic}',
  'Mic muted': 'Microfone silenciado', 'Mic on': 'Microfone ligado', 'Join voice': 'Entrar na conversa por voz',
  'Unmute microphone': 'Ativar microfone', 'Mute microphone': 'Silenciar microfone',
  'Cancel microphone request': 'Cancelar solicitação de microfone', 'Leave voice': 'Sair da conversa por voz',
  'Enable sound': 'Ativar som', 'Your character': 'Seu personagem', 'Close customization': 'Fechar personalização',
  'Done': 'Concluir', 'Customize your desk': 'Personalizar sua mesa', 'Free desk': 'Mesa livre',
  'Desk notes': 'Recados da mesa', 'Your desk': 'Sua mesa', '{name}\'s desk': 'Mesa de {name}',
  'Close desk panel': 'Fechar painel da mesa',
  'Changes save live. Done or Esc returns to your seated view.': 'As alterações são salvas automaticamente. Concluir ou Esc volta à visão sentada.',
  'Done or Esc closes this panel; press E afterwards to stand up.': 'Concluir ou Esc fecha este painel; depois pressione E para levantar.',
  'Move': 'Mover', 'Jump': 'Pular', 'Left / Right click Punch': 'Clique esquerdo / direito para socar',
  'Alternate': 'Alternar', 'Use / sit': 'Usar / sentar',
  'Click the scene to look around · Esc to release mouse · GIFs to react': 'Clique na cena para olhar ao redor · Esc para liberar o mouse · GIFs para reagir',
  'Click the scene to play · GIFs to react': 'Clique na cena para jogar · GIFs para reagir',
  'YOUR MEETING SPOT': 'SEU PONTO DE ENCONTRO', 'Ready to work': 'Vamos trabalhar', 'together?': 'juntos?',
  'Pick a name and join the office.': 'Escolha um nome e entre no escritório.',
  'Open another tab to try it with a friend.': 'Abra outra aba para testar com um amigo.',
  'What should we call you?': 'Como podemos chamar você?', 'Your name': 'Seu nome',
  'Join the office →': 'Entrar no escritório →',
  'Movement + GIFs + opt-in voice and camera • headphones recommended': 'Movimento + GIFs + voz e câmera opcionais • recomendamos fones de ouvido',
  'Character appearance': 'Aparência do personagem', 'Rotating character preview': 'Prévia giratória do personagem',
  'Drag to rotate · ← → keys': 'Arraste para girar · teclas ← →',
  'Make it yours.': 'Do seu jeito.', 'Saved automatically on this browser.': 'Salvo automaticamente neste navegador.',
  'Top': 'Parte de cima', 'T-shirt': 'Camiseta', 'Hoodie': 'Moletom', 'Jacket': 'Jaqueta',
  'Bottoms': 'Parte de baixo', 'Trousers': 'Calça', 'Shorts': 'Bermuda', 'Shoes': 'Calçados',
  'Boots': 'Botas', 'Sneakers': 'Tênis', 'Top color': 'Cor da parte de cima',
  'Bottoms color': 'Cor da parte de baixo', 'Shoe color': 'Cor dos calçados', 'Skin tone': 'Tom de pele',
  'Hair': 'Cabelo', 'Short': 'Curto', 'Bob': 'Chanel', 'No hair': 'Sem cabelo',
  'Buzz cut': 'Raspado', 'Side part': 'Repartido de lado', 'Quiff': 'Topete',
  'Short curls': 'Cachos curtos', 'Afro': 'Afro', 'Long': 'Longo',
  'Ponytail': 'Rabo de cavalo', 'Bun': 'Coque', 'Twin braids': 'Duas tranças',
  'Hat': 'Chapéu', 'No hat': 'Sem chapéu', 'Engineer hard hat': 'Capacete de engenheiro',
  'Cowboy hat': 'Chapéu de caubói', 'Feather headband': 'Faixa com pena', 'Beanie': 'Gorro', 'Cap': 'Boné',
  'Face': 'Rosto', 'Smile': 'Sorriso', 'Neutral': 'Neutro', 'Surprised': 'Surpreso',
  'Hair color': 'Cor do cabelo', 'Hat color': 'Cor do chapéu', 'Wear backpack': 'Usar mochila', 'Backpack color': 'Cor da mochila',
  'Mint': 'Menta', 'Apricot': 'Damasco', 'Lavender': 'Lavanda', 'Sky': 'Azul-céu', 'Rose': 'Rosa',
  'Ink': 'Tinta', 'Cream': 'Creme', 'Caramel': 'Caramelo', 'Porcelain': 'Porcelana', 'Peach': 'Pêssego',
  'Warm beige': 'Bege quente', 'Tan': 'Bronzeado', 'Brown': 'Marrom', 'Deep brown': 'Marrom intenso',
  'Safety yellow': 'Amarelo de segurança', 'Auburn': 'Ruivo', 'Black': 'Preto', 'Dark brown': 'Marrom escuro',
  'Blond': 'Loiro', 'Silver': 'Prateado', 'White': 'Branco', 'Oak': 'Carvalho', 'Walnut': 'Nogueira',
  'Dawn': 'Amanhecer', 'Ocean': 'Oceano', 'Forest': 'Floresta', 'Grid': 'Grade', 'Stripes': 'Listras', 'Dots': 'Bolinhas',
  'Empty': 'Vazio', 'Succulent': 'Suculenta', 'Cactus': 'Cacto', 'Monstera': 'Costela-de-adão', 'Mug': 'Caneca',
  'Stack of books': 'Pilha de livros', 'Rubber duck': 'Patinho de borracha', 'Figurine': 'Miniatura',
  'Snow globe': 'Globo de neve', 'Headphones': 'Fones de ouvido', 'Second monitor': 'Segundo monitor', 'Lava lamp': 'Luminária de lava',
  'Available': 'Disponível', 'Busy': 'Ocupado', 'Away': 'Ausente',
  'Desktop': 'Tampo', 'Chair': 'Cadeira', 'Screen': 'Tela', 'Lamp': 'Luminária', 'Keyboard': 'Teclado',
  'Objects': 'Objetos', 'Poster': 'Pôster', 'Details & notes': 'Detalhes e recados',
  'No notes yet.': 'Nenhum recado ainda.', 'Remove note from {name}': 'Remover recado de {name}', 'Remove': 'Remover',
  'Desk customization': 'Personalização da mesa', 'Touch a + on your desk, or choose a part below.': 'Toque em um + na sua mesa ou escolha uma parte abaixo.',
  'Desk parts': 'Partes da mesa', 'Name plate': 'Placa de nome', 'Your name ✨': 'Seu nome ✨',
  'Mood / now playing': 'Humor / ouvindo agora', '🎧 lo-fi beats': '🎧 batidas lo-fi', 'Status light': 'Luz de status',
  'Chair color': 'Cor da cadeira', 'Desktop: {name}': 'Tampo: {name}', 'Preset wallpaper': 'Papel de parede predefinido',
  'Wallpaper image link': 'Link da imagem de fundo', 'Apply': 'Aplicar', 'Loading…': 'Carregando…', 'Wallpaper applied.': 'Papel de parede aplicado.',
  'Any HTTPS image. Animated GIFs show a still frame; use the poster for animation. The preset shows if the image cannot load.': 'Qualquer imagem HTTPS. GIFs animados mostram uma imagem estática; use o pôster para animações. Se a imagem não carregar, o fundo predefinido será exibido.',
  'Lamp color': 'Cor da luminária', 'Lamp on': 'Luminária ligada', 'Keyboard color': 'Cor do teclado',
  'Back left': 'Atrás à esquerda', 'Front left': 'Frente à esquerda', 'Front right': 'Frente à direita',
  'Poster GIF': 'GIF do pôster', 'Direct .gif link (empty to remove)': 'Link direto .gif (vazio para remover)', 'Pin': 'Fixar',
  'Notes from friends': 'Recados dos amigos', 'Confirm release': 'Confirmar liberação',
  'Release this desk? Its style and notes will be deleted.': 'Liberar esta mesa? O estilo e os recados serão excluídos.',
  'Yes, release my desk': 'Sim, liberar minha mesa', 'Keep it': 'Manter', 'Release desk': 'Liberar mesa',
  'Leave a sticky note': 'Deixe um recado', 'Coffee later? ☕': 'Um café mais tarde? ☕', 'Sent': 'Enviado', 'Stick it': 'Deixar recado',
  'You already have a desk. Release it first to move here.': 'Você já tem uma mesa. Libere-a primeiro para mudar para cá.',
  'Nobody owns this desk yet. Make it yours: colors, wallpaper, plate, and props.': 'Esta mesa ainda não tem dono. Deixe-a do seu jeito: cores, fundo, placa e objetos.',
  'Claim this desk': 'Reservar esta mesa',
  'You': 'Você', 'Room webcams': 'Câmeras da sala', 'Turn camera off': 'Desligar câmera',
  'Cancel camera request': 'Cancelar solicitação de câmera', 'Turn camera on': 'Ligar câmera',
  'Visible to everyone in this room · No audio': 'Visível para todos nesta sala · Sem áudio', 'Camera off · No audio': 'Câmera desligada · Sem áudio',
  'GIF reactions': 'Reações com GIFs', 'GIF picker': 'Seletor de GIFs', 'Send a GIF': 'Enviar um GIF', 'GIF link': 'Link do GIF',
  'Paste a direct .gif link…': 'Cole um link direto .gif…',
  'Shows above your head for 8 seconds. External images load for everyone.': 'Aparece acima da sua cabeça por 8 segundos. As imagens externas são carregadas para todos.',
  'Connect to send GIFs.': 'Conecte-se para enviar GIFs.', 'Wait 2 seconds between GIFs.': 'Aguarde 2 segundos entre GIFs.',
  'Recent GIFs': 'GIFs recentes', 'Send recent GIF {count}': 'Enviar GIF recente {count}',
  'Use a direct HTTPS .gif link from Tenor, GIPHY, or Discord—not a share page.': 'Use um link HTTPS direto .gif do Tenor, GIPHY ou Discord, não uma página de compartilhamento.',
  'Use a full https:// link to an image.': 'Use um link completo https:// para uma imagem.',
  "This site doesn't allow embedding its images (or the link is broken). Try Imgur or Unsplash.": 'Este site não permite incorporar suas imagens (ou o link está quebrado). Tente Imgur ou Unsplash.',
  'Voice connection failed. Leave voice and join again. Some networks require a TURN relay.': 'A conexão de voz falhou. Saia da conversa e entre novamente. Algumas redes exigem um servidor TURN.',
  'Voice requires a supported browser on HTTPS or localhost.': 'A voz exige um navegador compatível em HTTPS ou localhost.',
  'Microphone disconnected. Join voice to try again.': 'Microfone desconectado. Entre na conversa por voz para tentar novamente.',
  'A camera connection failed. Turn the camera off and on to retry; this network may require TURN.': 'Uma conexão de câmera falhou. Desligue e ligue a câmera para tentar novamente; esta rede pode exigir TURN.',
  'Could not start camera sharing. Check your connection and ICE configuration, then retry.': 'Não foi possível compartilhar a câmera. Verifique a conexão e a configuração ICE e tente novamente.',
  'Could not connect a webcam. Turn the camera off and on to retry.': 'Não foi possível conectar uma câmera. Desligue e ligue a câmera para tentar novamente.',
  'Webcams require HTTPS or localhost and a supported browser.': 'As câmeras exigem HTTPS ou localhost e um navegador compatível.',
  'Could not access your webcam.': 'Não foi possível acessar sua câmera.',
  'Camera permission denied. Allow camera access in your browser, then try again.': 'Permissão de câmera negada. Permita o acesso à câmera no navegador e tente novamente.',
  'Edit {name}': 'Editar {name}', '{name}\'s desk poster': 'Pôster da mesa de {name}',
  '{name}\'s GIF reaction': 'Reação com GIF de {name}',
  'Poster unavailable': 'Pôster indisponível', "{name}'s poster": 'Pôster de {name}',
  'GIF unavailable': 'GIF indisponível', "{name}'s GIF": 'GIF de {name}',
  'Press E to claim': 'Pressione E para reservar',
  'Microphone permission denied. Allow microphone access in your browser, then try again.': 'Permissão de microfone negada. Permita o acesso ao microfone no navegador e tente novamente.',
  'Could not start voice. Check your microphone and ICE server configuration, then try again.': 'Não foi possível iniciar a voz. Verifique o microfone e a configuração do servidor ICE e tente novamente.',
}
updateDocument()

export function translate(text: string, locale: Language, values: Record<string, string | number> = {}): string {
  const template = locale === 'pt-BR' ? pt[text] ?? text : text
  return template.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match))
}
export function useI18n() {
  const locale = useSyncExternalStore(listener => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }, () => language)
  return { language: locale, t: (text: string, values?: Record<string, string | number>) => translate(text, locale, values) }
}
