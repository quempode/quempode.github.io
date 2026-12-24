// Trampo Certo (empregos e diárias): telas do site. Toda regra importante é conferida de novo no banco (supabase/banco.sql).
const C = window.CONFIG, $ = s => document.querySelector(s), tela = $('#tela');
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const MINIMO = 10; // letras na descrição do anúncio (o banco confere também)
let areas = [], areaVista = '', servicoVisto = '', formaVista = ''; // áreas e serviços vêm do banco: o responsável muda pelo painel
// cidades de Rondônia, do banco: só as abertas podem ser escolhidas
let cidades = [];
const carregarCidades = async () => { if (!cidades.length) cidades = await rpc('cidades'); };
const cidadeAtual = () => { let c = perfil?.cidade; if (!c) try { c = Number(localStorage.getItem('cidade')); } catch { } return cidades.find(x => x.codigo === c && (x.aberta || perfil)) || cidades.find(x => x.aberta) || { codigo: 1100080, nome: 'Costa Marques', uf: 'RO' }; };
const nomeCidade = c => c.nome + ', ' + c.uf;
const campoCidade = c => `<div class="campo-cidade"><input class="grande" data-cidade autocomplete="off" maxlength="60" aria-label="Nome da cidade" placeholder="Digite o nome da cidade" value="${c ? esc(nomeCidade(c)) : ''}" data-codigo="${c?.codigo || ''}"><div class="cidades" role="group" aria-label="Cidades" aria-live="polite"></div></div>`;
function sugerirCidades(i) { // as abertas podem ser tocadas; as outras aparecem como ainda não disponíveis
  const l = i.nextElementSibling, q = sem(i.value.split(',')[0].trim()); if (i.dataset.codigo) { l.innerHTML = ''; return; }
  const achadas = cidades.filter(c => (q || c.aberta) && sem(c.nome).startsWith(q)).sort((a, b) => b.aberta - a.aberta).slice(0, 6);
  l.innerHTML = achadas.map(c => c.aberta ? `<button type="button" class="claro" data-acao="escolher-cidade" data-id="${c.codigo}"><b>${esc(nomeCidade(c))}</b><small>Disponível</small></button>`
    : `<p>${esc(nomeCidade(c))}<small>Em breve</small></p>`).join('') || `<p>Ainda não estamos nessa cidade. Por enquanto: ${esc(cidades.filter(c => c.aberta).map(nomeCidade).join('; '))}.</p>`;
}
const carregarAreas = async () => { let ligada; [areas, ligada] = await Promise.all([rpc('areas'), rpc('cobranca_ligada')]); GRATIS = !ligada; };
// tabela de preços: tipo → semanas → [normal, urgente]. GRATIS vem do banco: o responsável liga a cobrança no painel.
const PRECOS = { diaria: { 1: [5, 10], 2: [7.5, 15], 3: [10, 20] }, emprego: { 1: [10, 20], 2: [15, 30], 3: [20, 40] } }, PRECO_RAPIDO = 2.5, RAPIDO = false; let GRATIS = true; // serviço rápido: preço único, 3 dias no ar. RAPIDO = false: desligado por enquanto (no banco, privado.rapido_ligado)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const plural = (n, a, b) => `${n} ${n == 1 ? a : b}`;
const sem = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Porto_Velho' }).format(new Date());
const data = s => new Date(s + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' });
const reais = v => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: v % 1 ? 2 : 0 });
const dinheiro = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fone = f => f.replace(/^(\d\d)(\d+)(\d{4})$/, '($1) $2-$3');
let sb, user = null, perfil = null, vagas = [], minhas = new Set(), proprios = new Set(), emailCodigo = '', emailLogin = '', entrada = '', vez = 0; // entrada: '' = e-mail e senha, 'criar' = e-mail e senha novos, 'esqueci' = código no e-mail

// ===== avisos =====
let relogio;
const dizer = t => { const m = $('#msg'); m.textContent = t; m.hidden = false; clearTimeout(relogio); relogio = setTimeout(() => m.hidden = true, 6000); };
function traduzir(e) {
  const t = e?.message || '';
  if (e?.code === 'P0001') return t;
  if (/rate limit|security purposes|too many/i.test(t)) return 'Muitos pedidos seguidos. Espere um minuto e tente de novo.';
  if (/signups not allowed/i.test(t)) return 'Não achei cadastro com esse e-mail. Confira ou toque em "Criar cadastro".';
  if (/different from the old/i.test(t)) return 'Essa já é a sua senha. Escolha outra.';
  if (/weak|password should/i.test(t)) return 'Essa senha é fraca. Misture letras e números.';
  if (/expired|invalid.*(token|otp)|token/i.test(t)) return 'Código errado ou vencido. Confira ou peça outro.';
  if (/fetch|network|load failed/i.test(t)) return 'Sem conexão com a internet. Tente de novo.';
  if (/check|invalid input|null value/i.test(t)) return 'Algum campo está incompleto ou errado. Confira e tente de novo.';
  return 'Não deu certo agora. Tente de novo em alguns instantes.';
}
const certo = r => { if (r.error) throw r.error; return r.data; };
const rpc = async (nome, args) => certo(await sb.rpc(nome, args));
let pedidoInstalar = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); pedidoInstalar = e; });
addEventListener('appinstalled', () => { pedidoInstalar = null; contarInstalacao(true); });
// conta quantos celulares têm o app, com um número sorteado que não diz quem é a pessoa
async function contarInstalacao(agora) {
  const hoje = new Date().toDateString(); if (!sb || !(agora || instalado()) || localStorage.getItem('app-contado') === hoje) return;
  let id = localStorage.getItem('app-numero'); if (!id) localStorage.setItem('app-numero', id = crypto.randomUUID());
  try { await rpc('registrar_instalacao', { qual: id }); localStorage.setItem('app-contado', hoje); } catch (e) { console.warn(e); }
}
const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ehIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const podeAvisar = () => LOCAL || ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!window.CONFIG?.chaveAvisos);
const b64 = s => Uint8Array.from(atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function avisoDoAparelho() { // a inscrição deste celular, se houver
  if (LOCAL) return localStorage.getItem('aviso-teste');
  try { const reg = await navigator.serviceWorker.getRegistration(); return await reg?.pushManager.getSubscription() || null; } catch { return null; }
}
// som curto do Trampo Certo quando chega aviso com o app aberto (com o app fechado, quem toca é o celular)
let audio;
document.addEventListener('pointerdown', () => { // o navegador só libera som depois do primeiro toque
  try { audio ||= new AudioContext(); if (audio.state === 'suspended') audio.resume(); } catch { }
});
function tocar() {
  if (audio?.state !== 'running') return;
  [[659.25, 0], [880, .11], [1318.5, .22]].forEach(([nota, quando]) => [[1, .16], [2, .04]].forEach(([vezes, volume]) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + quando;
    o.frequency.value = nota * vezes; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(volume, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + .7);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .75);
  }));
}
navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.chegou) { tocar(); atualizarNovas(); if ($('#mensagens')) buscarMensagens().catch(() => { }); } });
// ===== ligar as notificações =====
// O celular tem uma ligação só, que serve para qualquer conta: ao sair, ela fica guardada e só deixa de valer para aquela conta.
// Criar uma nova é a parte que às vezes falha no Android, então reaproveitamos a que existe e, se faltar, tentamos sozinhos.
let avisosLigados = false, ligandoAvisos = null, avisosDepois = 0;
const permitiuAvisos = () => LOCAL ? !!localStorage.getItem('aviso-teste') : podeAvisar() && Notification.permission === 'granted';
const PASSOS = () => instalado() ? 'As notificações estão bloqueadas neste celular. Segure o dedo no ícone do Trampo Certo, toque em "Informações do app", depois em "Notificações", e ligue. Volte aqui: os avisos ligam sozinhos.' : 'As notificações estão bloqueadas neste navegador. Toque no desenho ao lado do endereço, depois em "Permissões" e "Notificações", e escolha Permitir. Volte aqui: os avisos ligam sozinhos.';
async function inscrever() {
  if (LOCAL) return { endpoint: localStorage.getItem('aviso-teste'), keys: { p256dh: 'chave-de-teste-123', auth: 'segredo-teste' } };
  for (const espera of [1, 2, 3, 5, 8, 13, 0]) {
    try { const { pushManager: pm } = await navigator.serviceWorker.ready; return (await pm.getSubscription() || await pm.subscribe({ userVisibleOnly: true, applicationServerKey: b64(window.CONFIG.chaveAvisos) })).toJSON(); }
    catch (e) { console.warn(e); if (!espera) throw e; await new Promise(r => setTimeout(r, espera * 1000)); }
  }
}
// só o tipo do erro, sem nenhum dado da pessoa, para achar o defeito nos registros
const contarFalha = e => { if (!LOCAL) sb.functions?.invoke('avisar-vaga?falha=' + encodeURIComponent(`app ${e?.name}: ${String(e?.message).slice(0, 90)}`), { method: 'GET' }).catch(() => { }); };
function ligarAvisos() { // roda por trás e nunca duas vezes ao mesmo tempo
  return ligandoAvisos ||= (async () => {
    const de = user?.id;
    try { const p = await inscrever(); if (user?.id === de && perfil) { await rpc('salvar_inscricao', { p }); avisosLigados = user?.id === de; } }
    catch (e) { console.warn(e); avisosDepois = Date.now() + 60000; contarFalha(e); }
    ligandoAvisos = null; if (user?.id !== de) conferirAvisos();
    mostrarEstadoAvisos(); mostrarConvite(); return avisosLigados;
  })();
}
// quem já permitiu não precisa tocar em nada: ao abrir, entrar na conta ou voltar para o app, liga sozinho
function conferirAvisos() { if (perfil && !avisosLigados && Date.now() > avisosDepois && permitiuAvisos()) { $('#dlg-avisos').close(); ligarAvisos(); } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') conferirAvisos(); });
async function pedirPermissao() { // devolve '' quando permitiu, ou o que falta fazer
  if (LOCAL) { if (!localStorage.getItem('aviso-teste')) localStorage.setItem('aviso-teste', 'https://teste.local/' + crypto.randomUUID()); return ''; }
  if (!podeAvisar()) return ehIphone() && !instalado() ? 'No iPhone, instale o app na tela de início e abra por lá para ativar os avisos.' : 'Este navegador não recebe avisos. Tente pelo Chrome.';
  const r = await Notification.requestPermission(); return r === 'granted' ? '' : r === 'denied' ? PASSOS() : 'Quando o celular perguntar, toque em "Permitir".';
}
async function desativarAvisos() { // ao sair da conta: o celular deixa de receber os avisos dela
  const s = await avisoDoAparelho(); avisosLigados = false; if (!s) return;
  try { await rpc('apagar_inscricao', { qual: LOCAL ? s : s.endpoint }); } catch { }
}
async function mostrarEstadoAvisos() {
  const el = $('#p-avisos-estado'); if (!el) return;
  const sim = permitiuAvisos(), b = $('.perfil [data-acao="ativar-avisos"]'); if (b) b.hidden = sim || !podeAvisar();
  el.textContent = avisosLigados ? 'Avisos ativados neste celular.' : sim ? 'Você já permitiu. Estamos ligando os avisos, pode continuar usando o app.' : podeAvisar() ? !LOCAL && Notification.permission === 'denied' ? PASSOS() : 'Os avisos ainda não estão ativados neste celular.'
    : ehIphone() && !instalado() ? 'No iPhone, os avisos funcionam depois de instalar o app na tela de início.' : 'Este navegador não recebe avisos.';
}
function oferecerApp() {
  if (instalado()) return;
  const d = $('#instalar'), ios = ehIphone();
  $('#inst-ok').hidden = !pedidoInstalar;
  $('#inst-como').textContent = pedidoInstalar ? '' : ios
    ? 'No Safari, toque no botão Compartilhar (o quadrado com a seta) e depois em "Adicionar à Tela de Início". Abra o app por lá e entre com seu e-mail e senha.'
    : 'No menu do navegador (os três pontinhos ⋮), toque em "Instalar aplicativo" ou "Adicionar à tela inicial". Depois, abra o app pela tela do celular.';
  $('#inst-como').hidden = !$('#inst-como').textContent;
  d.querySelector('.claro').textContent = pedidoInstalar ? 'Agora não' : 'Entendi';
  d.showModal();
}
async function instalarApp() {
  const p = pedidoInstalar; if (!p) return; pedidoInstalar = null; $('#instalar').close();
  p.prompt(); if ((await p.userChoice).outcome !== 'accepted') return;
  const b = $('#baixe'); if (b) $('.pronto .quiz-lista a').textContent = 'Continuar', b.innerHTML = '<h2>Agora abra o aplicativo</h2><p>Em instantes o Trampo Certo aparece na tela do seu celular. Abra por lá e toque em "Permitir" para receber as notificações.</p>';
  else dizer('Pronto! Em instantes o Trampo Certo aparece na tela do seu celular. Abra por lá.');
}
// no aplicativo instalado: pergunta uma vez se a pessoa quer notificações. Quem nega liga depois em Perfil
let perguntouAvisos = false;
async function perguntarAvisos(p) {
  if (perguntouAvisos || !perfil || !instalado() || !podeAvisar() || !['inicio', 'pronto', 'meus', 'avisos', 'vaga'].includes(p) || localStorage.getItem('avisos-negou')) return;
  if (permitiuAvisos() || !LOCAL && Notification.permission === 'denied' || document.querySelector('dialog[open]')) return;
  perguntouAvisos = true;
  $('#avi-p').textContent = perfil.papel === 'contratar' ? 'Saiba na hora quando alguém se candidatar ou mandar mensagem.' : 'Saiba na hora quando sair uma diária ou vaga de emprego para você, ou chegar mensagem.';
  $('#dlg-avisos').showModal();
}
// Pix Copia e Cola: texto no padrão do Banco Central, montado aqui mesmo (campo + tamanho + conteúdo, com conferência no fim)
function codigoPix({ chave, nome, falta, codigo }) {
  const c = (id, t) => id + String(t.length).padStart(2, '0') + t, limpo = t => t.normalize('NFD').replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().trim();
  const t = c('00', '01') + c('26', c('00', 'br.gov.bcb.pix') + c('01', chave)) + c('52', '0000') + c('53', '986') + c('54', Number(falta).toFixed(2)) + c('58', 'BR') + c('59', limpo(nome).slice(0, 25)) + c('60', 'COSTA MARQUES') + c('62', c('05', codigo)) + '6304';
  let r = 0xFFFF; for (const x of t) { r ^= x.charCodeAt(0) << 8; for (let i = 0; i < 8; i++) r = (r & 0x8000 ? r << 1 ^ 0x1021 : r << 1) & 0xFFFF; }
  return t + r.toString(16).toUpperCase().padStart(4, '0');
}
// plano mensal para empresas (um só): os mesmos números do banco
const PLANO = { nome: 'Profissional', valor: 29.9, anuncios: 10, urgentes: 2 };
const diaMes = d => new Date(d).toLocaleDateString('pt-BR'), diasAte = d => Math.ceil((new Date(d) - Date.now()) / 864e5);
const botoesPix = p => `<p class="valor-pix">${dinheiro(p.falta)}</p><p>Copie o código e cole no app do seu banco, em Pix Copia e Cola. Quem recebe: <b>${esc(p.nome)}</b>.</p><button type="button" data-acao="copiar-pix" data-id="${esc(codigoPix(p))}">Copiar código Pix</button><details><summary>Ver o código</summary><p class="codigo-pix">${esc(codigoPix(p))}</p></details>`;
function verPlanos(e) {
  const l = e.plano || {}, vale = l.ativo, pg = l.pagamento, perto = vale && diasAte(l.ate) <= 5;
  const situacao = vale ? `<div class="analise"><b>Plano ${PLANO.nome} ativo até ${diaMes(l.ate)}</b>${GRATIS ? '' : `<p>Usados neste mês: ${l.usados} de ${PLANO.anuncios} anúncios e ${l.urgentes} de ${PLANO.urgentes} urgentes.</p>`}${e.estado === 'conferida' ? '' : '<p>O selo aparece quando a empresa for aprovada.</p>'}</div>` : l.plano ? `<div class="recusado"><b>Seu plano ${PLANO.nome} venceu em ${diaMes(l.ate)}</b><p>Seus anúncios continuam no ar, sem o selo de verificada.</p></div>` : '';
  const pix = pg ? `<div class="pagar"><b>Plano ${PLANO.nome}, 30 dias</b>${pg.avisou ? '<p>Estamos conferindo seu pagamento. O plano começa assim que ele for confirmado.</p>' : `${botoesPix(pg)}<button type="button" class="claro" data-acao="paguei-plano">Já paguei</button><button type="button" class="link" data-acao="plano" data-id="">Desistir</button>`}</div>` : '';
  // vale e ainda falta tempo: não há o que contratar. Quem usa grátis pode contratar quando a cobrança começar
  const botao = pg || (vale && (GRATIS ? !perto || !l.gratis : !perto && !l.gratis)) ? '' : `<button type="button" data-acao="plano" data-id="pro">${l.plano && (perto || !vale) ? 'Renovar plano' : 'Contratar plano'}</button>`;
  return `<section class="cartao plano-emp" id="planos"><h2>Plano ${PLANO.nome}</h2><p class="valor-pix">${dinheiro(PLANO.valor)}<small> por mês</small></p>${GRATIS ? '<p class="bom">Grátis no lançamento</p>' : ''}${situacao}${pix}${botao}
    <h3>Informações do plano</h3><ul><li><b>Selo de empresa verificada</b> nos seus anúncios.</li><li><b>${PLANO.anuncios} anúncios por mês</b>, e ${PLANO.urgentes} deles podem ser urgentes.</li><li>Os anúncios não acumulam: o que sobrar em um mês não passa para o outro.</li><li>Vale 30 dias e não renova sozinho. Nada é cobrado sem você pedir.</li><li>Sem plano, ou se passar dos ${PLANO.anuncios}, você paga por anúncio.</li></ul></section>`;
}
// logos das empresas: vêm uma vez só e ficam na memória enquanto o app está aberto
const LOGOS = new Map();
const logo = (codigo, nome) => codigo ? `<img class="logo" alt="Logo de ${esc(nome)}" data-marca="${esc(codigo)}" ${LOGOS.get(codigo) ? `src="${esc(LOGOS.get(codigo))}"` : 'hidden'}>` : '';
async function mostrarLogos() {
  const faltam = [...new Set([...document.querySelectorAll('img[data-marca]')].map(i => i.dataset.marca))].filter(c => !LOGOS.has(c));
  try { for (let i = 0; i < faltam.length; i += 60) { const lote = faltam.slice(i, i + 60); for (const m of await rpc('marcas', { codigos: lote })) LOGOS.set(m.codigo, m.logo); } } catch (e) { console.warn(e); }
  document.querySelectorAll('img[data-marca][hidden]').forEach(i => { const u = LOGOS.get(i.dataset.marca); if (u) { i.src = u; i.hidden = false; } });
}
// a logo inteira, sem cortar, em fundo branco e bem leve
let logoNova = '';
async function prepararLogo(arquivo) {
  const u = URL.createObjectURL(arquivo), i = new Image();
  try {
    i.src = u; await i.decode();
    const t = 240, c = document.createElement('canvas'), x = c.getContext('2d'), k = Math.min(t / i.naturalWidth, t / i.naturalHeight), l = i.naturalWidth * k, a = i.naturalHeight * k; c.width = c.height = t;
    x.fillStyle = '#fff'; x.fillRect(0, 0, t, t); x.imageSmoothingQuality = 'high'; x.drawImage(i, (t - l) / 2, (t - a) / 2, l, a);
    for (const q of [.88, .75, .6, .4]) { const d = c.toDataURL('image/jpeg', q); if (d.length <= 60000) return d; }
    return '';
  } catch { return ''; } finally { URL.revokeObjectURL(u); }
}
const pagar = v => {
  const p = v.pagamento;
  if (v.inicio && v.inicio < hoje()) return '<div class="recusado"><b>A data de início já passou</b><p>Edite o anúncio com uma data nova antes de pagar.</p></div>';
  if (p.avisou) return '<div class="analise"><b>Conferindo seu pagamento</b><p>Assim que ele for confirmado, o anúncio entra no ar.</p></div>';
  return `<div class="pagar"><b>Anúncio aceito! Falta só o pagamento</b><p class="valor-pix">${dinheiro(p.falta)}</p><p>Copie o código e cole no app do seu banco, em Pix Copia e Cola. Quem recebe: <b>${esc(p.nome)}</b>.</p>
    <button type="button" data-acao="copiar-pix" data-id="${esc(codigoPix(p))}">Copiar código Pix</button><details><summary>Ver o código</summary><p class="codigo-pix">${esc(codigoPix(p))}</p></details><button type="button" class="claro" data-acao="ja-paguei" data-id="${esc(v.id)}">Já paguei</button></div>`;
};
const avisarPainel = () => { sb.functions?.invoke('avisar-vaga', { body: { painel: true } }).catch(() => { }); }; // o responsável fica sabendo na hora
function perguntar(titulo, texto, botao, campo, nao = 'Voltar') {
  const d = $('#dlg'); $('#dlg-t').textContent = titulo; $('#dlg-p').textContent = texto; $('#dlg-ok').textContent = botao; $('#dlg .claro').textContent = nao; $('#dlg .claro').hidden = !nao;
  $('#dlg-l').hidden = !campo; $('#dlg-l span').textContent = campo?.nome || ''; $('#dlg-c').value = ''; $('#dlg-c').required = !!campo?.precisa;
  d.returnValue = ''; d.showModal();
  return new Promise(r => d.addEventListener('close', () => r(d.returnValue === 'ok' ? { texto: $('#dlg-c').value.trim() } : null), { once: true }));
}

// ===== endereços: ./ , ./?vaga=ID , ./?p=NOME =====
const ir = (href, troca) => { history[troca ? 'replaceState' : 'pushState'](null, '', href); return abrir(); };
const ICONES = {
  inicio: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  vagas: '<circle cx="11" cy="11" r="7"/><path d="M16 16l5 5"/>', anunciar: '<path d="M12 5v14M5 12h14"/>',
  meus: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>', perfil: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>' };
// anúncios da própria pessoa: neles não aparece o botão de se candidatar
async function carregarProprios() { proprios = new Set(perfil && !perfil.bloqueado ? (await rpc('minhas_vagas')).map(x => x.id) : []); }

// ===== conversa =====
let relogioConversa, novas = 0, avisosNovos = 0;
function mostrarSino() { // sino no topo, só para quem já tem cadastro
  const s = $('#sino'), n = perfil ? avisosNovos : 0; s.hidden = !perfil; s.querySelector('.novas')?.remove(); if (n) s.insertAdjacentHTML('beforeend', etiqueta(n));
  s.setAttribute('aria-label', n ? `Notificações: ${plural(n, 'nova', 'novas')}` : 'Notificações'); if (new URLSearchParams(location.search).get('p') === 'avisos') s.setAttribute('aria-current', 'page'); else s.removeAttribute('aria-current');
}
const lerConversa = () => { const q = new URLSearchParams(location.search); return { qual: q.get('id'), com: q.get('com') || user.id }; };
const linkConversa = (vaga, com) => `./?p=conversa&id=${esc(vaga)}&com=${esc(com)}`;
const etiqueta = n => n ? ` <span class="novas">${n > 99 ? '99+' : n}</span>` : '';
const botaoConversa = (vaga, com, n, claro) => `<a class="botao${claro ? ' claro' : ''}" href="${linkConversa(vaga, com)}">${n ? 'Mensagem nova' : 'Conversar'}${etiqueta(n)}</a>`;
async function atualizarNovas() { // número de mensagens novas em cima de "Meus"
  mostrarSino(); if (!perfil) return; try { [novas, avisosNovos] = await Promise.all([rpc('mensagens_novas'), rpc('avisos_novos')]); } catch { return; }
  mostrarSino();
  const m = $('#menu a[href="./?p=meus"]'); if (!m) return; m.querySelector('.novas')?.remove(); if (novas) m.insertAdjacentHTML('beforeend', etiqueta(novas));
}
const horaMsg = q => { const d = new Date(q), h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? h : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + h; };
const balao = m => m.contrato ? `<li class="acordo" data-m="${esc(m.id)}"><p><b>${m.minha ? 'Você contratou esta pessoa' : '🎉 Parabéns, você foi contratado!'}</b></p><p>${m.minha ? 'Ela já recebeu o aviso.' : 'Combine os últimos detalhes.'} O WhatsApp está liberado.</p><small>${horaMsg(m.quando)}</small></li>` : `<li class="balao${m.minha ? ' minha' : ''}" data-m="${esc(m.id ?? 0)}"><p class="texto">${esc(m.texto)}</p><small>${m.minha ? 'Você, ' : ''}${horaMsg(m.quando)}</small></li>`;
// localização: abre o Google Maps pelo endereço comum dele, sem chave e sem custo
const linkMapa = p => `https://www.google.com/maps/search/?api=1&query=${Number(p.lat)},${Number(p.lng)}`;
const botaoMapa = p => p ? `<a class="botao claro" target="_blank" rel="noopener" href="${linkMapa(p)}">Abrir no Google Maps</a>` : '';
const lerPonto = t => { const [, lat, lng] = /(-?\d{1,2}[.,]\d{3,})\s*[,; ]\s*(-?\d{1,3}[.,]\d{3,})/.exec(t) || []; return lat ? { lat: +(+lat.replace(',', '.')).toFixed(5), lng: +(+lng.replace(',', '.')).toFixed(5) } : null; };
const noBrasil = p => p && p.lat >= -34 && p.lat <= 6 && p.lng >= -74 && p.lng <= -34;
function marcarPonto(p, margem) {
  $('#v-ponto').value = p ? `${p.lat},${p.lng}` : '';
  $('#v-ponto-ver').innerHTML = p ? `<p class="bom">Local marcado${margem ? `, com margem de uns ${margem} metros` : ''}.</p><div class="acoes">${botaoMapa(p)}<button type="button" class="link" data-acao="tirar-ponto">Tirar</button></div>` : '';
  $('#v-ponto-usar').textContent = p ? 'Marcar de novo' : 'Usar minha localização';
}
const botaoZap = (numero, nome, titulo) => numero ? `<a class="botao verde" target="_blank" rel="noopener" href="${esc(zap(numero, `Olá, ${nome}! Fechamos o serviço "${titulo}" no Trampo Certo.`))}">Conversar no WhatsApp</a>` : '';
const botaoContratar = (vaga, com, nome) => `<button type="button" data-acao="contratar" data-id="${esc(vaga)}" data-com="${esc(com)}" data-nome="${esc(nome)}">Contratar</button>`;
// notas de 1 a 5 depois do serviço
const estrelas = n => '★'.repeat(n) + '☆'.repeat(5 - n);
const notaDe = n => n ? `<span class="nota"><span aria-hidden="true">★</span> ${Number(n.media).toLocaleString('pt-BR', { minimumFractionDigits: 1 })} <small>(${plural(n.total, 'avaliação', 'avaliações')})</small></span>` : '';
const avaliacao = (a, vaga, com, nome) => !a ? '' : !a.pode ? `<p class="fraco">Você pode dar uma nota para ${esc(nome)} a partir de ${a.desde.split('-').reverse().join('/')}.</p>` : `<div class="avaliar"><p><b>${a.nota ? `Sua nota para ${esc(nome)}` : `O serviço acabou? Dê uma nota para ${esc(nome)}`}</b></p><div class="estrelas" role="group" aria-label="Nota para ${esc(nome)}">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-acao="avaliar" data-id="${esc(vaga)}" data-com="${esc(com)}" data-n="${n}" aria-label="${plural(n, 'estrela', 'estrelas')}" aria-pressed="${n === a.nota}" class="${n <= a.nota ? 'cheia' : ''}">${n <= a.nota ? '★' : '☆'}</button>`).join('')}</div><p class="fraco">${a.nota ? 'Toque em outra estrela para mudar.' : 'Os outros veem só a média.'}</p></div>`;
// parte de cima da conversa (contratar ou WhatsApp) e limite de 3 mensagens até a resposta
function mostrarAcordo(c) {
  const a = $('#acordo'), f = $('#f-mensagem'), r = $('#restam'), { qual, com } = lerConversa(); if (!a) return;
  const h = c.contratado ? `<p><b>${c.anunciante ? 'Contratado' : 'Você foi contratado'}</b></p>${botaoZap(c.whatsapp, c.nome, c.titulo)}${c.anunciante ? '' : botaoMapa(c.ponto)}${avaliacao(c.avaliar, qual, com, c.nome)}` : c.pode_contratar ? `<p>Fechou o acordo?</p>${botaoContratar(qual, com, c.nome)}` : '';
  if (a.dataset.h !== h) { a.dataset.h = h; a.innerHTML = h; a.hidden = !h; }
  if (f) f.hidden = c.restam === 0;
  r.textContent = c.restam === 0 ? 'Você já mandou 3 mensagens. Quando a pessoa responder, a conversa continua aqui.' : c.restam ? `Você pode mandar ${plural(c.restam, 'mensagem', 'mensagens')} até a pessoa responder.` : '';
  r.hidden = !r.textContent;
}
async function buscarMensagens() {
  const l = $('#mensagens'); if (!l) return clearInterval(relogioConversa);
  const c = await rpc('conversa', { ...lerConversa(), depois: Number(l.lastElementChild?.dataset.m || 0) });
  if (!l.isConnected) return; mostrarAcordo(c);
  const novo = c.mensagens.filter(m => !l.querySelector(`[data-m="${m.id}"]`)); if (!novo.length) return;
  const noFim = l.scrollHeight - l.scrollTop - l.clientHeight < 80;
  $('#conversa-vazia')?.remove(); l.insertAdjacentHTML('beforeend', novo.map(balao).join('')); if (noFim || novo.some(m => m.minha)) l.scrollTop = l.scrollHeight;
}
// convite para ligar os avisos neste celular (some quando já estão ligados)
const CONVITE = '<div class="convite" id="convite" hidden><p>Quer receber aviso quando chegar mensagem ou resposta do seu anúncio?</p><button type="button" data-acao="ativar-avisos">Ativar avisos</button></div>';
async function mostrarConvite() { const c = $('#convite'); if (c) c.hidden = !podeAvisar() || permitiuAvisos(); }
setInterval(() => { if (document.visibilityState === 'visible') { atualizarNovas(); conferirAvisos(); } }, 60000);

function menu(p) {
  const itens = [['', 'Início', 'inicio'], ['anunciar', 'Anunciar', 'anunciar'], ['meus', 'Meus', 'meus'], user ? ['perfil', 'Perfil', 'perfil'] : ['entrar', 'Entrar', 'perfil']];
  $('#menu').innerHTML = itens.map(([k, n, i]) => `<a href="./${k && '?p=' + k}" ${k === p ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[i]}</svg>${n}${k === 'meus' ? etiqueta(novas) : ''}</a>`).join('');
}
function cabecalho(titulo, descricao, caminho = '', dados) {
  document.title = titulo; $('meta[name=description]').content = descricao;
  const base = location.origin + location.pathname;
  let l = $('link[rel=canonical]'); if (!l) { l = document.createElement('link'); l.rel = 'canonical'; document.head.append(l); } l.href = base + caminho;
  $('#dados-google')?.remove();
  if (dados) { const s = document.createElement('script'); s.type = 'application/ld+json'; s.id = 'dados-google'; s.textContent = JSON.stringify(dados); document.head.append(s); }
}

// ===== pedaços de tela =====
const POR = { hora: 'por hora', dia: 'por dia', servico: 'pelo serviço', mes: 'por mês' };
// tipos de anúncio: [nome, plural no filtro, desenho, explicação curta, explicação ao escolher]
const FORMAS = {
  rapido: ['Serviço rápido', 'Rápidos', '⚡', 'Para chamar um profissional para um serviço curto. 1 por mês.', 'Escolha o tipo de serviço e diga o que precisa. Quem se interessar manda mensagem e vocês combinam o valor no chat.'],
  diaria: ['Diária', 'Diárias', '🗓️', 'Trabalho por dia, com valor certo ou a combinar no chat.', 'Diária é trabalho de vez em quando, pago por dia. Em casa de família, mais de 2 dias por semana na mesma casa já é emprego com carteira assinada. Em empresa ou sítio, trabalho fixo também precisa de registro.'],
  emprego: ['Emprego', 'Empregos', '💼', 'Vaga fixa com carteira assinada, horário e salário.', 'Vaga fixa, com carteira assinada. Informe o horário e o salário.'] };
const preco = v => v.valor == null ? `<p class="valor">${v.forma === 'rapido' ? 'Combine o valor no chat' : v.forma === 'emprego' ? 'Salário a combinar' : 'Valor a combinar'}</p>` : `<p class="valor">${reais(v.valor)} <small>${POR[v.cobranca]}</small></p>`;
const quando = v => v.forma === 'rapido' ? 'Serviço rápido' : v.forma === 'diaria' ? ['Diária', v.inicio ? `começa ${data(v.inicio)}` : 'data a combinar', v.dias && plural(v.dias, 'dia', 'dias'), plural(v.pessoas, 'pessoa', 'pessoas')].filter(Boolean).join(', ') : ['Emprego com carteira assinada', v.horario && esc(v.horario), plural(v.pessoas, 'vaga', 'vagas')].filter(Boolean).join(', ');
const ramo = v => esc(v.tipo) + (v.servico ? ': ' + esc(v.servico) : '');
const inclui = v => [v.almoco && 'almoço', v.transporte && 'transporte'].filter(Boolean).join(' e ');
const selo = v => v.urgente ? '<span class="selo">Urgente</span>' : '';
const doc = c => c.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5');
const conferida = v => v.empresa ? ' <span class="conferida">Empresa verificada</span>' : '';
const quemAnuncia = v => `<div class="de-quem">${logo(v.marca, v.quem)}<p>${v.pagina ? `<a href="./?p=marca&id=${esc(v.marca)}">${esc(v.quem)}</a>` : esc(v.quem)}${conferida(v)}${v.nota ? `<br>${notaDe(v.nota)}` : ''}</p></div>`;
const resumo = v => `${selo(v)}<h3><a href="./?vaga=${esc(v.id)}">${esc(v.titulo)}</a></h3>${preco(v)}${v.forma === 'rapido' ? `<p class="curto">${esc(v.detalhes)}</p>` : ''}<p>${esc(v.lugar)}. ${quando(v)}.</p><p class="fraco">${ramo(v)}.</p>${inclui(v) ? `<p class="fraco">Inclui ${inclui(v)}.</p>` : ''}${quemAnuncia(v)}${v.total ? `<p class="fraco"><b>${candidatos(v.total)}.</b></p>` : ''}`;
const candidatos = n => n ? plural(n, 'pessoa já se candidatou', 'pessoas já se candidataram') : 'Ninguém se candidatou ainda. Seja o primeiro';
const zap = (numero, texto) => `https://wa.me/${numero ? '55' + numero : ''}?text=${encodeURIComponent(texto)}`;
const enderecoVaga = v => `${location.origin}${location.pathname}?vaga=${v.id}`;
const compartilhar = v => `<a class="botao claro" target="_blank" rel="noopener" href="${esc(zap('', `${v.titulo} em ${v.cidade?.nome || 'Costa Marques'}${v.valor == null ? '' : ', ' + reais(v.valor) + ' ' + POR[v.cobranca]}. Veja e se candidate: ${enderecoVaga(v)}`))}">Compartilhar</a>`;
const vazio = (t, link, nome) => `<div class="vazio"><p>${t}</p>${link ? `<a class="botao" href="${link}">${nome}</a>` : ''}</div>`;

// ===== cadastro em forma de quiz: uma pergunta por tela =====
const PAPEIS = { trabalhar: ['💪', 'Quero trabalhar', 'Ver serviços e me candidatar'], contratar: ['🤝', 'Quero contratar', 'Anunciar e achar quem faça'], ambos: ['🔄', 'Os dois', 'Trabalhar e também contratar'] };
const OBJETIVOS = ['trabalhar', 'contratar'];
const escolherObjetivo = (atual = '') => `<div class="escolhas objetivos" role="group" aria-label="O que você quer fazer">${OBJETIVOS.map(k => `<button type="button" class="escolha" data-acao="objetivo" data-id="${k}" aria-pressed="${k === atual}"><span class="desenho" aria-hidden="true">${PAPEIS[k][0]}</span><span><b>${PAPEIS[k][1]}</b><small>${PAPEIS[k][2]}</small></span></button>`).join('')}</div>`;
const DESENHOS = { 'Limpeza': '🧹', 'Babá e cuidados': '👶', 'Construção': '🧱', 'Comércio': '🛒', 'Área rural': '🐄', 'Outros': '✨' };
const desenho = a => DESENHOS[a] || '🔧';
// escolha com botões do próprio app, no lugar das listas do celular
const opcao = (nome, valor, ligado, dentro, mais = 'type="radio" required') => `<label class="toque"><input name="${nome}" value="${esc(valor)}" ${mais} ${ligado ? 'checked' : ''}><span>${dentro}</span></label>`;
const marcado = nome => $(`#f-vaga [name=${nome}]:checked`)?.value || '';
const figura = a => `<i aria-hidden="true">${desenho(a)}</i><b>${esc(a)}</b>`;
// exemplo de descrição para cada área
const EXEMPLOS = {
  'Construção': 'Ex.: Trocar a fiação de 3 quartos e colocar 8 tomadas. A casa é de alvenaria e o material já está comprado. Das 7h às 17h. Precisa levar as ferramentas.',
  'Limpeza': 'Ex.: Faxina em casa de 3 quartos e 2 banheiros, com janelas e quintal. Das 7h às 16h. Os produtos já estão na casa.',
  'Área rural': 'Ex.: Fazer 500 metros de cerca com 5 fios de arame. Os postes já estão no lugar. Das 6h às 16h. Tem alojamento e ferramentas no sítio.',
  'Babá e cuidados': 'Ex.: Cuidar de duas crianças, de 3 e 6 anos, de segunda a sexta, das 7h às 17h. Dar almoço e levar na escola.',
  'Comércio': 'Ex.: Atender no balcão e repor as prateleiras. De segunda a sábado, das 8h às 18h. Precisa ter boa conversa e saber usar o computador.' };
const EXEMPLOS_RAPIDOS = { 'Construção': 'Ex.: Instalar uma tomada na cozinha.', 'Limpeza': 'Ex.: Cortar a grama do quintal, que é pequeno.', 'Área rural': 'Ex.: Consertar um pedaço da cerca que caiu.', 'Babá e cuidados': 'Ex.: Ficar com uma criança de 5 anos na sexta à noite.', 'Comércio': 'Ex.: Ajudar a descarregar um caminhão de mercadoria.' };
const EXEMPLO = 'Ex.: Conte o que precisa ser feito, o tamanho do serviço, o horário e o que a pessoa precisa levar.';
const FRASES = ['Tenho experiência', 'Aprendo rápido', 'Posso começar logo', 'Tenho transporte', 'Tenho ferramentas', 'Trabalho nos fins de semana'];
const SEXOS = { feminino: 'Feminino', masculino: 'Masculino', nao: 'Prefiro não dizer' };
// nascimento: a pessoa digita só os números (dia, mês e ano) e as barras entram sozinhas
const barras = t => t.replace(/\D/g, '').slice(0, 8).replace(/^(\d\d)(\d)/, '$1/$2').replace(/^(\d\d\/\d\d)(\d)/, '$1/$2');
const lerNascimento = t => { const [, d, m, a] = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(t.trim()) || [], x = a && new Date(Date.UTC(a, m - 1, d)); return x && x.getUTCDate() == d && x.getUTCMonth() == m - 1 ? `${a}-${m}-${d}` : ''; };
function erroNascimento(t) {
  const iso = lerNascimento(t); if (!iso) return 'Confira a data de nascimento. Exemplo: 25/03/1990.';
  const h = new Date(), ate = a => `${h.getFullYear() - a}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
  return iso > ate(18) ? 'O Trampo Certo é só para maiores de 18 anos.' : iso < ate(100) ? 'Confira o ano de nascimento.' : '';
}
const lerQuiz = () => { try { return JSON.parse(sessionStorage.getItem('quiz')) || {}; } catch { return {}; } };
const guardarQuiz = q => sessionStorage.setItem('quiz', JSON.stringify(q));
const passosQuiz = q => q.papel === 'contratar' ? ['papel', 'cidade', 'nome', 'zap', 'sexo', 'como', 'fim'] : ['papel', 'cidade', 'nome', 'zap', 'voce', 'avisos', 'sobre', ...(q.papel === 'ambos' ? ['como'] : []), 'fim'];
function telaQuiz() {
  const q = lerQuiz(), passos = passosQuiz(q), n = Math.min(q.n || 0, passos.length - 1), passo = passos[n], nome = esc((q.nome || '').split(' ')[0]);
  cabecalho('Seu cadastro', 'Seu cadastro no Trampo Certo.');
  const escolha = (tipo, campo, valor, desenho, titulo, texto, marcado) => `<label class="escolha"><input type="${tipo}" name="${campo}" value="${esc(valor)}" ${marcado ? 'checked' : ''}><span class="desenho" aria-hidden="true">${desenho}</span><span><b>${titulo}</b>${texto ? `<small>${texto}</small>` : ''}</span></label>`;
  const [pergunta, ajuda, corpo, botao] = {
    papel: () => ['O que você procura?', 'Toque em uma opção. Dá para mudar depois.', `<div class="escolhas">${Object.entries(PAPEIS).map(([k, [d, t, x]]) => escolha('radio', 'q-papel', k, d, t, x, q.papel === k)).join('')}</div>`, 'Continuar'],
    cidade: () => [q.papel === 'contratar' ? 'Em qual cidade você quer contratar?' : q.papel === 'trabalhar' ? 'Em qual cidade você quer trabalhar?' : 'Qual é a sua cidade?', 'Digite o nome e toque na cidade. Dá para trocar depois, na aba Início.', campoCidade(cidades.find(c => c.codigo === q.cidade)), 'Continuar'],
    nome: () => ['Como você se chama?', q.papel === 'trabalhar' ? 'Escreva seu nome e sobrenome.' : 'Escreva seu nome e sobrenome. Se tiver empresa, ela vem depois.', `<input id="q-nome" class="grande" aria-label="Seu nome" required minlength="2" maxlength="60" autocomplete="name" value="${esc(q.nome)}">`, 'Continuar'],
    zap: () => [`Prazer, ${nome}! Qual é o seu WhatsApp?`, q.papel === 'contratar' ? 'Ele não aparece no anúncio.' : 'Ninguém vê seu número. Ele só aparece para quem contratar você.', `<input id="q-zap" class="grande" aria-label="WhatsApp com DDD" type="tel" inputmode="tel" required maxlength="20" autocomplete="tel" placeholder="(69) 99999-0000" value="${esc(q.zap)}">`, 'Continuar'],
    sexo: () => ['Qual é o seu sexo?', 'Não aparece nos seus anúncios.', `<div class="escolhas">${Object.entries(SEXOS).map(([k, t]) => escolha('radio', 'q-sexo', k, { feminino: '👩', masculino: '👨', nao: '🙂' }[k], t, '', q.sexo === k)).join('')}</div>`, 'Continuar'],
    como: () => ['Vai contratar como pessoa física ou empresa?', RAPIDO ? 'O Serviço rápido é só para pessoa física. Empresas usam Diária ou Emprego.' : 'Se tiver CNPJ, você pode anunciar com o nome da empresa.', `<div class="escolhas">${escolha('radio', 'q-como', 'pf', '🙋', 'Pessoa física', 'Os anúncios saem com o seu nome', q.como === 'pf')}${escolha('radio', 'q-como', 'pj', '🏢', 'Empresa', 'Você coloca o CNPJ e a gente busca os dados', q.como === 'pj')}</div>`, 'Continuar'],
    voce: () => ['Seu sexo e sua idade', 'Quem anunciou vê isso quando você se candidata.', `<div class="escolhas">${Object.entries(SEXOS).map(([k, t]) => escolha('radio', 'q-sexo', k, { feminino: '👩', masculino: '👨', nao: '🙂' }[k], t, '', q.sexo === k)).join('')}</div><label>Data de nascimento<input id="q-nasc" class="grande nasc" inputmode="numeric" required maxlength="10" autocomplete="off" placeholder="dia/mês/ano" value="${esc(q.nasc)}"></label><p class="fraco">Só a idade aparece, nunca a data.</p>`, 'Continuar'],
    avisos: () => ['Que tipo de trabalho você quer?', 'Pode marcar vários. ' + (LOCAL || window.CONFIG?.chaveAvisos ? 'A gente avisa quando aparecer um novo.' : 'Em breve, a gente avisa no celular quando aparecer um novo.'), `<div class="escolhas duas">${areas.map(({ area: t, servicos: s }) => escolha('checkbox', 'q-avisos', t, desenho(t), esc(t), esc(s.slice(0, 3).join(', ')), q.avisos?.includes(t))).join('')}</div><button type="button" class="claro" data-acao="quiz-todos">Marcar todos</button>`, 'Continuar'],
    sobre: () => ['Fale um pouco sobre você', 'Onde já trabalhou e por quanto tempo? O que sabe fazer? É isso que ajuda você a ser escolhido.', `<div class="frases">${FRASES.map(f => `<button type="button" class="claro" data-acao="quiz-frase" data-id="${f}">+ ${f}</button>`).join('')}</div><textarea id="q-sobre" aria-label="Sobre você" rows="6" maxlength="1500" placeholder="Ex.: Trabalhei dois anos em mercado e faço faxina em casas.">${esc(q.sobre)}</textarea><p class="fraco">Não escreva CPF nem endereço.</p>`, 'Continuar'],
    fim: () => [`Falta só confirmar, ${nome}!`, 'O Trampo Certo é só para maiores de idade.', `<label class="escolha"><input id="q-aceito" type="checkbox" required><span><b>Tenho 18 anos ou mais</b><small>E aceito as <a href="./?p=regras" target="_blank">regras de uso</a> e a <a href="./?p=privacidade" target="_blank">política de privacidade</a>.</small></span></label>`, q.papel !== 'trabalhar' && q.como === 'pj' ? 'Continuar para o CNPJ' : 'Concluir cadastro'],
  }[passo]();
  return [`<form id="f-quiz" class="quiz" data-passo="${passo}"><div class="andamento"><p class="fraco">Pergunta ${n + 1} de ${passos.length}</p><progress max="${passos.length}" value="${n + 1}" aria-label="Andamento do cadastro"></progress></div>
    <h1>${pergunta}</h1><p class="fraco">${ajuda}</p>${corpo}
    <div class="quiz-botoes">${n ? '<button type="button" class="claro" data-acao="quiz-voltar">Voltar</button>' : '<button type="button" class="claro" data-acao="sair">Sair</button>'}<button id="q-ir">${botao}</button></div></form>`, () => { $('#q-nome, #q-zap')?.focus(); ajustarQuiz(); const i = $('#f-quiz [data-cidade]'); if (i) sugerirCidades(i); }];
}
// nas perguntas que podem ficar em branco, o botão vira "Pular"
function ajustarQuiz() {
  const f = $('#f-quiz'); if (!f) return;
  const vazio = f.dataset.passo === 'avisos' ? !f.querySelector('[name=q-avisos]:checked') : f.dataset.passo === 'sobre' ? !$('#q-sobre').value.trim() : null;
  if (vazio !== null) $('#q-ir').textContent = vazio ? 'Pular' : 'Continuar';
  if (f.dataset.passo === 'cidade') $('#q-ir').disabled = !f.querySelector('[data-cidade]').dataset.codigo;
  if (['papel', 'sexo', 'como'].includes(f.dataset.passo)) $('#q-ir').disabled = !f.querySelector(':checked');
}
function anotarQuiz() { // guarda o que está na tela, para não perder ao voltar ou atualizar
  const f = $('#f-quiz'), q = lerQuiz(); if (!f) return q;
  if (f.dataset.passo === 'papel') q.papel = f.querySelector(':checked')?.value;
  if ($('#q-nome')) q.nome = $('#q-nome').value.trim();
  if ($('#q-zap')) q.zap = $('#q-zap').value.trim();
  if (f.dataset.passo === 'cidade') q.cidade = Number(f.querySelector('[data-cidade]').dataset.codigo) || undefined;
  if (f.dataset.passo === 'sexo') q.sexo = f.querySelector(':checked')?.value;
  if (f.dataset.passo === 'como') q.como = f.querySelector(':checked')?.value;
  if (f.dataset.passo === 'avisos') q.avisos = [...f.querySelectorAll(':checked')].map(x => x.value);
  if ($('#q-nasc')) { q.sexo = f.querySelector(':checked')?.value; q.nasc = $('#q-nasc').value; }
  if ($('#q-sobre')) q.sobre = $('#q-sobre').value.trim();
  guardarQuiz(q); return q;
}

// ===== apresentação da pessoa: igual no perfil e na lista de candidatos =====
const iniciais = nome => { const p = nome.trim().split(/\s+/); return esc(((p[0]?.[0] || '') + (p.length > 1 ? p.at(-1)[0] : '')).toUpperCase()); };
const avatar = (id, nome, foto) => `<span class="avatar"><span aria-hidden="true">${iniciais(nome)}</span>${foto ? `<img alt="Foto de ${esc(nome)}" data-foto="${esc(id)}" hidden>` : ''}</span>`;
const sexoIdade = (sexo, idade) => [sexo !== 'nao' && SEXOS[sexo], idade && idade + ' anos'].filter(Boolean).join(', ');
const idadeDe = iso => { if (!iso) return 0; const [a, m, d] = iso.split('-').map(Number), h = new Date(); return h.getFullYear() - a - (h.getMonth() + 1 < m || (h.getMonth() + 1 === m && h.getDate() < d) ? 1 : 0); };
const fichasTrab = l => l?.length ? `<span class="chips">${l.map(a => `<span>${esc(a)}</span>`).join('')}</span>` : '<p>Nenhum trabalho escolhido ainda.</p>';
function cartaoEmpresa(e) {
  const [texto, botao] = !e ? ['<p class="fraco">Tem CNPJ ou MEI? Digite o número e a gente puxa o nome, o endereço, o telefone e o e-mail. A resposta sai em até 72 horas.</p>', 'Cadastrar empresa']
    : { analise: ['<p>Em análise. A resposta sai em até 72 horas.</p>', 'Ver cadastro'], conferida: ['<p class="bom">Empresa aprovada</p>', 'Ver empresa e plano'], recusada: ['<p class="erro">Cadastro não aprovado</p>', 'Corrigir cadastro'] }[e.estado];
  return `<section class="cartao"><h2>${e ? esc(e.nome) : 'Empresa'}</h2>${texto}<a class="botao${e ? ' claro' : ''}" href="./?p=empresa">${botao}</a></section>`;
}
function verPerfil(p, e) {
  const trab = p.papel !== 'contratar', falta = trab ? [!p.foto && 'foto', !(p.sexo && p.nascimento) && 'sexo e idade', !p.sobre && 'descrição'].filter(Boolean) : [];
  const linha = (nome, valor, obs) => `<div><dt>${nome}</dt><dd>${valor}${obs ? `<small>${obs}</small>` : ''}</dd></div>`;
  return [`<div class="perfil estreito"><section class="cartao"><div class="ficha">${avatar(user.id, p.nome, p.foto)}<div><h1>${esc(p.nome)}</h1>${trab && sexoIdade(p.sexo, idadeDe(p.nascimento)) ? `<p>${sexoIdade(p.sexo, idadeDe(p.nascimento))}</p>` : ''}<p class="fraco">${{ trabalhar: 'Procura trabalho', contratar: 'Contrata', ambos: 'Trabalha e contrata' }[p.papel]}</p>${notaDe(p.nota)}</div></div>
    ${trab && p.sobre ? `<p class="texto">${esc(p.sobre)}</p>` : ''}${falta.length ? `<p class="dica-perfil">Complete seu perfil para ser mais escolhido. Falta: ${falta.join(', ').replace(/, ([^,]*)$/, ' e $1')}.</p>` : ''}
    <a class="botao" href="./?p=perfil&editar=1">Editar perfil</a></section>
    <section class="cartao"><h2>Seus dados</h2><dl class="dados">${linha('WhatsApp', esc(fone(p.whatsapp)), 'Só aparece depois de fechar uma contratação.')}${linha('E-mail', esc(user.email || ''))}${linha('Cidade', esc(nomeCidade(cidadeAtual())), 'Para trocar, use o botão na aba Início.')}${trab && p.como_empresa ? linha('Empresa', esc(p.empresa_nome), esc(p.empresa_sobre)) : ''}</dl></section>
    ${trab ? `<section class="cartao"><h2>Notificações de trabalho</h2><p class="fraco">Você recebe uma notificação quando sair anúncio novo destes trabalhos:</p><div id="p-trabalhos">${fichasTrab(p.avisos)}</div><button type="button" data-acao="trabalhos">Escolher trabalhos</button></section>` : ''}
    ${cartaoEmpresa(e)}
    <section class="cartao"><h2>Avisos neste celular</h2><p class="fraco" id="p-avisos-estado"></p><button type="button" data-acao="ativar-avisos" hidden>Ativar avisos</button></section>
    <section class="cartao conta"><h2>Conta</h2><button type="button" data-acao="trocar-senha">Trocar senha</button><button type="button" data-acao="sair">Sair da conta</button><button type="button" class="perigo" data-acao="excluir-conta">Excluir minha conta</button></section></div>`, () => { mostrarEstadoAvisos(); mostrarFotos(); }];
}

// ===== telas =====
let achada; // empresa que acabou de ser buscada na Receita e ainda não foi salva
const telas = {
  async inicio() {
    await carregarCidades(); const aqui = cidadeAtual();
    cabecalho(`Trampo Certo: empregos e diárias em ${nomeCidade(aqui)}`, `Trampo Certo: empregos e diárias em ${nomeCidade(aqui)}: limpeza, babá, construção, comércio e roça. Candidate-se de graça.`);
    let destaque; [vagas, , , destaque] = await Promise.all([rpc('vagas_abertas'), carregarAreas(), carregarProprios(), rpc('empresas_destaque').catch(e => { console.warn(e); return []; })]);
    vagas = vagas.filter(v => !v.cidade || v.cidade.codigo === aqui.codigo);
    destaque.forEach(e => LOGOS.set(e.codigo, e.logo));
    if (!areas.some(a => a.area === areaVista)) areaVista = servicoVisto = '';
    return [`<div class="hero"><div class="hero-texto"><h1>Encontre quem faz ou quem precisa</h1><p>Limpeza, babá, obra, comércio e roça. Quem quer trabalhar se candidata <b class="risco">de graça.</b></p>
      <button type="button" class="botao-cidade" data-acao="cidade"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg><b>${esc(nomeCidade(aqui))}</b><span>Trocar</span></button>
      <form id="f-busca" class="busca-grande" role="search"><label class="campo"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16 16l5 5"/></svg><input id="busca" type="search" placeholder="O que você precisa?" aria-label="O que você precisa?"></label><button>Buscar<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button></form></div><img src="rua.svg?v=3" alt=""></div>
      <section class="filtros" aria-label="Escolher os anúncios"><h2>O que você procura?</h2>
        <div class="segmento" role="group" aria-label="Tipo de anúncio">${[['', 'Tudo'], ...Object.entries(FORMAS).filter(([k]) => k !== 'rapido' || RAPIDO).map(([k, f]) => [k, f[1]])].map(([k, t]) => `<button type="button" data-acao="forma" data-id="${k}" aria-pressed="${k === formaVista}">${t}</button>`).join('')}</div>
        <div class="tijolos" role="group" aria-label="Área do serviço">${areas.map(({ area: a }) => `<button type="button" data-acao="area" data-id="${esc(a)}" aria-pressed="${a === areaVista}">${figura(a)}</button>`).join('')}</div>
        <div id="f-servicos" role="group" aria-labelledby="f-qual" hidden></div></section>
      ${perfil || jaEntrou() ? '' : '<a class="primeira-vez" href="./?p=ajuda"><span><b>Primeira vez aqui?</b> Veja como funciona em 3 passos</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>'}
      ${destaque.length ? `<section class="vitrine"><h2>Empresas em destaque</h2><div>${destaque.map(e => `<a href="./?p=marca&id=${esc(e.codigo)}">${logo(e.codigo, e.nome)}<span>${esc(e.nome)}</span></a>`).join('')}</div></section>` : ''}
      <div class="topo"><h2 id="titulo-lista"></h2><p class="fraco" id="conta" aria-live="polite"></p><button type="button" class="link" id="limpar" data-acao="limpar-filtros">Limpar filtros</button></div>
      <div class="grade" id="lista"></div>`, () => { listarServicos(); filtrar(); }];
  },
  async vaga(id) {
    vagas = await rpc('vagas_abertas');
    const v = vagas.find(x => x.id === id);
    if (!v) { cabecalho('Vaga encerrada', 'Esta vaga não está mais aberta.'); return [`<div class="estreito">${vazio('Esta vaga não está mais aberta.', './', 'Ver vagas abertas')}</div>`]; }
    if (perfil && !perfil.bloqueado) minhas = new Set((await Promise.all([rpc('minhas_candidaturas'), carregarProprios()]))[0].map(x => x.id));
    const fim = new Date(Math.min(new Date(v.ate), v.inicio ? new Date(v.inicio + 'T23:59:59-04:00') : Infinity)).toISOString();
    const onde = v.cidade || cidadeAtual();
    cabecalho(`${v.titulo} em ${nomeCidade(onde)} | Trampo Certo`, `${v.titulo}: ${v.lugar}. ${quando(v)}.`, '?vaga=' + v.id, {
      '@context': 'https://schema.org', '@type': 'JobPosting', title: v.titulo, description: `<p>${esc(v.detalhes || v.titulo)}</p><p>${esc(v.lugar)}. ${quando(v)}.</p>`,
      datePosted: v.publicada, validThrough: fim, ...(v.forma !== 'emprego' && { employmentType: v.forma === 'diaria' ? 'PER_DIEM' : 'CONTRACTOR' }), hiringOrganization: { '@type': 'Organization', name: v.quem },
      jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: onde.nome, addressRegion: onde.uf, addressCountry: 'BR' } },
      ...(v.valor != null && v.cobranca !== 'servico' && { baseSalary: { '@type': 'MonetaryAmount', currency: 'BRL', value: { '@type': 'QuantitativeValue', value: Number(v.valor), unitText: { hora: 'HOUR', dia: 'DAY', mes: 'MONTH' }[v.cobranca] } } }) });
    return [`<article class="estreito cartao">${selo(v)}<h1>${esc(v.titulo)}</h1>${preco(v)}<p>${esc(v.lugar)}, ${esc(nomeCidade(onde))}. ${quando(v)}.</p>${v.forma === 'rapido' ? '' : `<p>${inclui(v) ? 'Inclui ' + inclui(v) + '.' : 'Almoço e transporte não incluídos.'}</p>`}
      ${v.detalhes ? `<p class="texto">${esc(v.detalhes)}</p>` : ''}${v.tem_ponto ? '<p class="fraco">📍 O local exato no mapa é liberado para quem for contratado.</p>' : ''}<p class="fraco">${ramo(v)}. Anunciado por:</p>${quemAnuncia(v)}<p><b>${candidatos(v.total)}.</b></p>
      ${proprios.has(v.id) ? '<p class="bom">Este anúncio é seu.</p><a class="botao" href="./?p=meus">Ver candidatos</a>' : minhas.has(v.id) ? `<p class="bom">Você já se candidatou. Combine tudo pela conversa. O WhatsApp é liberado se você for contratado.</p>${botaoConversa(v.id, user.id, 0)}` : `<form id="f-candidatar" class="largo-p" data-id="${esc(v.id)}">${perfil?.como_empresa ? `<fieldset><legend>Como quer se candidatar?</legend><label class="marcar"><input type="radio" name="como" value="pf" checked>Pessoa física: ${esc(perfil.nome)}</label><label class="marcar"><input type="radio" name="como" value="pj">Empresa: ${esc(perfil.empresa_nome)}</label></fieldset>` : ''}<label>${v.forma === 'rapido' ? 'Mande uma mensagem<small>Diga quando pode ir e quanto cobra, ou pergunte o que precisar. Depois vocês combinam no chat.</small>' : `Conte sua experiência para ${v.forma === 'emprego' ? 'esta vaga' : 'este serviço'}<small>Com o que já trabalhou, há quanto tempo e quando pode começar. A descrição do seu perfil vai junto.</small>`}<textarea id="c-msg" rows="5" maxlength="1000" placeholder="${v.forma === 'rapido' ? 'Ex.: Posso ir hoje à tarde. Cobro R$ 80 e levo as ferramentas.' : 'Ex.: Já fiz esse serviço por dois anos. Tenho as ferramentas e posso começar amanhã cedo.'}"></textarea></label><p class="fraco">Só quem anunciou vai ver seu nome, foto, sexo, idade e descrição. Seu WhatsApp e e-mail só aparecem se você for contratado.</p><button>${v.forma === 'emprego' ? 'Quero esta vaga' : 'Quero esse serviço'}</button></form>`}
      <div class="acoes">${compartilhar(v)}${proprios.has(v.id) ? '' : `<button class="claro" data-acao="denunciar" data-id="${esc(v.id)}">Denunciar</button>`}</div></article>`];
  },
  async entrar() {
    if (user) { ir(perfil ? './' : './?p=perfil', true); return null; }
    cabecalho('Entrar', 'Entre com seu e-mail e senha.');
    const foco = () => (tela.querySelector('input:placeholder-shown, input:not([value])') || tela.querySelector('input'))?.focus();
    if (emailCodigo) return [`<form id="f-codigo" class="form estreito"><h1 class="todo">Digite o código</h1><p class="todo">Enviamos um código para o e-mail abaixo. Se não achar, olhe a caixa de spam.</p>
      <label class="todo">Seu e-mail<input type="email" value="${esc(emailCodigo)}" readonly></label>
      <label class="todo">Código<input id="e-codigo" class="codigo" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,10}" maxlength="10" required></label><div class="todo acoes"><button>Continuar</button><button type="button" class="claro" data-acao="outro-email">Trocar e-mail ou pedir outro código</button></div></form>`, () => $('#e-codigo').focus()];
    const campo = `<label class="todo">Seu e-mail<input id="e-email" type="email" autocomplete="username" maxlength="120" required value="${esc(emailLogin)}"></label>`;
    if (entrada === 'criar') return [`<form id="f-criar" class="form estreito"><h1 class="todo">Criar cadastro${OBJETIVOS.includes(lerQuiz().papel) ? ' para ' + lerQuiz().papel : ''}</h1><p class="todo">É grátis e rápido. Coloque seu e-mail e escolha uma senha.</p>
      <label class="todo">Seu e-mail<small>Confira bem: é por ele que você troca a senha se esquecer.</small><input id="e-email" type="email" autocomplete="username" maxlength="120" required value="${esc(emailLogin)}"></label>
      <label class="todo">Escolha uma senha<small>Pelo menos 8 letras ou números. Não use a mesma senha do seu e-mail.</small><input id="n-senha" type="password" autocomplete="new-password" minlength="8" maxlength="72" required></label>
      <label class="todo">Repita a senha<input id="n-senha2" type="password" autocomplete="new-password" minlength="8" maxlength="72" required></label><label class="marcar todo"><input type="checkbox" data-mostrar="n-senha,n-senha2">Mostrar senha</label>
      <div class="todo acoes"><button>Cadastrar</button><a class="botao claro" href="./?p=entrar&login=1">Já tenho cadastro</a></div></form>`, foco];
    if (entrada) return [`<form id="f-email" class="form estreito"><h1 class="todo">Criar uma senha nova</h1><p class="todo">Enviamos um código para o seu e-mail. Com ele, você cria outra senha.</p>${campo}
      <div class="todo acoes"><button>Receber código</button><a class="botao claro" href="./?p=entrar&login=1">Já tenho senha</a></div></form>`, foco];
    // primeiro a pergunta; quem já entrou neste celular ou tocou em Não vai direto para o login
    if (!jaEntrou() && !new URLSearchParams(location.search).has('login')) return [`<section class="cartao novo-aqui estreito">${motivo() ? `<p class="fraco">Entre ou crie seu cadastro ${motivo()}</p>` : ''}<h1>É sua primeira vez aqui?</h1>
      <div class="sim-nao"><a class="botao" href="./?p=ajuda">Sim</a><a class="botao claro" href="./?p=entrar&login=1">Não</a></div><p class="fraco">Sim: veja como funciona e faça seu cadastro grátis.<br>Não: entre com seu e-mail e senha.</p></section>`];
    return [`<form id="f-login" class="form estreito"><h1 class="todo">${motivo() ? 'Entre ou crie seu cadastro ' + motivo() : 'Entrar'}</h1>${campo}
      <label class="todo">Senha<input id="e-senha" type="password" autocomplete="current-password" maxlength="72" required></label><label class="marcar todo"><input type="checkbox" data-mostrar="e-senha">Mostrar senha</label><p class="erro todo" id="e-erro" role="alert" hidden>E-mail ou senha errados. Esqueceu a senha? Toque em "Esqueci a senha" e enviamos um código para o seu e-mail.</p>
      <div class="todo acoes"><button>Entrar</button><button type="button" class="claro" data-acao="modo-entrada" data-id="esqueci">Esqueci a senha</button></div>
      <div class="todo primeiro"><p>Ainda não tem cadastro?</p><a class="botao claro" href="./?p=ajuda">Criar cadastro grátis</a></div></form>`, foco];
  },
  async senha() {
    cabecalho('Sua senha', 'Crie sua senha.');
    return [`<form id="f-senha" class="form estreito"><h1 class="todo">${temSenha() ? 'Criar uma senha nova' : 'Crie sua senha'}</h1><p class="todo">Nas próximas vezes, você entra com o e-mail e esta senha, sem código.</p>
      <label class="todo">Seu e-mail<input type="email" autocomplete="username" value="${esc(user.email)}" readonly></label>
      <label class="todo">Senha<small>Pelo menos 8 letras ou números. Não use a mesma senha do seu e-mail.</small><input id="n-senha" type="password" autocomplete="new-password" minlength="8" maxlength="72" required></label>
      <label class="todo">Repita a senha<input id="n-senha2" type="password" autocomplete="new-password" minlength="8" maxlength="72" required></label><label class="marcar todo"><input type="checkbox" data-mostrar="n-senha,n-senha2">Mostrar senha</label>
      <div class="todo acoes"><button>Salvar senha</button>${temSenha() ? '<a class="botao claro" href="./?p=perfil">Cancelar</a>' : '<button type="button" class="claro" data-acao="sair">Sair da conta</button>'}</div></form>`, () => $('#n-senha').focus()];
  },
  async perfil() {
    await Promise.all([carregarAreas(), carregarCidades()]);
    if (!perfil) return telaQuiz();
    cabecalho('Meu perfil', 'Seu cadastro.');
    const p = perfil;
    if (!new URLSearchParams(location.search).has('editar')) return verPerfil(p, await rpc('minha_empresa'));
    return [`<form id="f-perfil" class="estreito perfil"><h1>Editar perfil</h1>
      <section class="form"><h2 class="todo">Seus dados</h2>
        <div class="todo foto-campo" data-ver="trabalhar"><span class="avatar"><span aria-hidden="true">${iniciais(p.nome)}</span><img id="p-foto-ver" alt="Sua foto" ${p.foto ? `data-foto="${esc(user.id)}"` : ''} hidden></span><div><label class="botao claro" for="p-foto">${p.foto ? 'Trocar foto' : 'Colocar foto'}</label><input id="p-foto" class="escondido" type="file" accept="image/*">${p.foto ? '<button type="button" class="link" data-acao="apagar-foto">Apagar foto</button>' : ''}<small>Só quem receber sua candidatura vê.</small></div></div>
        <label>Nome<input id="p-nome" required minlength="2" maxlength="60" autocomplete="name" value="${esc(p.nome)}"></label>
        <label>WhatsApp com DDD<input id="p-zap" type="tel" required maxlength="20" autocomplete="tel" placeholder="(69) 99999-0000" value="${p.whatsapp ? esc(fone(p.whatsapp)) : ''}"></label>
        <label>Sexo<select id="p-sexo"><option value="">Escolha</option>${Object.entries(SEXOS).map(([k, t]) => `<option value="${k}" ${p.sexo === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label data-ver="trabalhar">Data de nascimento<input id="p-nasc" class="nasc" inputmode="numeric" required maxlength="10" autocomplete="off" placeholder="dia/mês/ano" value="${esc((p.nascimento || '').split('-').reverse().join('/'))}"><small>Só a idade aparece para quem anunciou.</small></label>
        <fieldset class="todo"><legend>O que você procura?</legend>${Object.entries(PAPEIS).map(([k, [, n]]) => `<label class="marcar"><input type="radio" name="papel" value="${k}" ${p.papel === k ? 'checked' : ''}>${n}</label>`).join('')}</fieldset></section>
      <section class="form" data-ver="trabalhar"><h2 class="todo">Seu trabalho</h2>
        <label class="todo">Fale sobre você<small>Onde já trabalhou e por quanto tempo, o que sabe fazer, cursos e dias livres. Vai junto em toda candidatura. Não escreva CPF nem endereço.</small><textarea id="p-sobre" rows="7" maxlength="1500" placeholder="Ex.: Trabalhei dois anos em mercado e três como ajudante de pedreiro. Sei pintar, rebocar e assentar piso. Tenho ferramentas e moto. Livre de segunda a sábado.">${esc(p.sobre)}</textarea></label></section>
      <section class="form" data-ver="trabalhar"><h2 class="todo">Empresa ou MEI</h2><label class="marcar todo"><input id="p-pj" type="checkbox" ${p.como_empresa ? 'checked' : ''}><span>Também trabalho como empresa ou MEI<small>Você escolhe em cada vaga se vai como pessoa ou como empresa.</small></span></label>
        <label class="todo" data-ver="trabalhar-pj">Nome da empresa<input class="p-empresa" maxlength="60" minlength="2" autocomplete="organization" value="${esc(p.empresa_nome)}"></label>
        <label class="todo" data-ver="trabalhar-pj">Fale sobre a empresa (se quiser)<small>Serviços que faz e trabalhos que já entregou.</small><textarea id="p-emp-sobre" rows="6" maxlength="1500" placeholder="Ex.: Fazemos pintura e pequenas reformas há cinco anos.">${esc(p.empresa_sobre)}</textarea></label></section>
      <div class="acoes"><button>Salvar</button><a class="botao claro" href="./?p=perfil">Cancelar</a></div></form>`, () => { ajustarPerfil(); mostrarFotos(); }];
  },
  async marca(id) {
    const e = id && await rpc('pagina_empresa', { qual: id });
    if (!e) { cabecalho('Empresa', 'Página da empresa.'); return [`<div class="estreito">${vazio('Esta página não está disponível.', './', 'Ver vagas abertas')}</div>`]; }
    cabecalho(`${e.nome} | Trampo Certo`, `Vagas e serviços de ${e.nome}.`, '?p=marca&id=' + e.codigo); LOGOS.set(e.codigo, e.logo);
    return [`<section class="cartao marca-topo">${logo(e.codigo, e.nome)}<div><h1>${esc(e.nome)}</h1><span class="conferida">Empresa verificada</span>${e.atividade ? `<p class="fraco">${esc(e.atividade)}</p>` : ''}${e.cidade ? `<p class="fraco">${esc(e.cidade)}</p>` : ''}</div></section>
      <section class="secao"><h2>Vagas abertas</h2>${e.vagas.length ? `<div class="grade">${e.vagas.map(v => `<article class="cartao">${resumo(v)}<div class="acoes"><a class="botao" href="./?vaga=${esc(v.id)}">Ver anúncio</a></div></article>`).join('')}</div>` : vazio('Esta empresa não tem vaga aberta agora.', './', 'Ver outras vagas')}</section>`];
  },
  async empresa() {
    cabecalho('Minha empresa', 'Cadastre sua empresa com o CNPJ.'); await carregarAreas(); logoNova = '';
    const cadastro = !!sessionStorage.getItem('cadastro-empresa'), depois = cadastro ? '<button type="button" class="claro" data-acao="empresa-depois">Deixar para depois</button>' : '';
    const e = achada ? { cnpj: achada.cnpj, dados: achada, nome: achada.fantasia || achada.razao, telefone: achada.telefone, email: achada.email, nova: true } : await rpc('minha_empresa');
    if (!e) return [`<form id="f-cnpj" class="form estreito"><h1 class="todo">${cadastro ? 'Qual é o CNPJ da sua empresa?' : 'Cadastrar empresa'}</h1><p class="todo">Digite o CNPJ. A gente busca o nome, o endereço, o telefone e o e-mail na Receita. MEI também pode.</p><p class="todo fraco">Depois de enviar, a resposta sai em até 72 horas.</p>
      <label class="todo">CNPJ<input id="n-cnpj" class="grande" required minlength="14" maxlength="18" autocomplete="off" autocapitalize="characters" placeholder="00.000.000/0000-00"></label><div class="todo acoes"><button>Buscar empresa</button>${depois}</div></form>`, () => $('#n-cnpj').focus()];
    const d = e.dados, linha = (nome, valor) => valor ? `<div><dt>${nome}</dt><dd>${esc(valor)}</dd></div>` : '', ativa = d.situacao === 'ATIVA';
    const falta = [!e.telefone && 'o telefone', !e.email && 'o e-mail'].filter(Boolean).join(' e ');
    const estado = e.nova ? '' : { analise: '<div class="analise"><b>Em análise</b><p>Vamos confirmar que a empresa é sua. A resposta sai em até 72 horas e aparece no sino. Enquanto isso, você já pode anunciar com o nome dela.</p></div>', conferida: `<p class="bom">Cadastro aprovado. ${e.logo ? 'A logo aparece nos anúncios feitos com o nome dela.' : 'Se quiser, coloque a logo para ela aparecer nos seus anúncios.'}${e.plano?.ativo ? ' O selo de verificada também.' : ''}</p>`, recusada: `<div class="recusado"><b>Cadastro não aprovado</b><p class="texto">${esc(e.motivo || 'Não conseguimos confirmar que a empresa é sua.')}</p><p>Corrija os dados e envie de novo.</p></div>` }[e.estado];
    return [`<div class="perfil estreito"><section class="cartao"><h1>${esc(e.nome)}</h1>${estado}${e.nova ? '<p>Confira se está tudo certo. O nome, o telefone e o e-mail você pode mudar logo abaixo.</p>' + (falta ? `<p class="dica-perfil">A Receita não informou ${falta} da empresa. Digite abaixo.</p>` : '') : ''}<h2>Dados da Receita</h2><dl class="dados">${linha('CNPJ', doc(e.cnpj))}${linha('Razão social', d.razao)}${linha('Nome fantasia', d.fantasia)}${linha('Situação', d.situacao[0] + d.situacao.slice(1).toLowerCase())}${linha('Atividade', d.atividade)}${linha('Endereço', d.endereco)}${linha('Cidade', d.cidade)}</dl></section>
      ${ativa ? `<form id="f-empresa" class="form" data-id="${esc(e.cnpj)}"><h2 class="todo">Logo, nome e contato</h2><div class="todo foto-campo"><img id="n-logo-ver" class="logo grande" alt="Logo da empresa" ${e.logo ? `src="${esc(e.logo)}"` : 'hidden'}><div><label class="botao claro" for="n-logo">${e.logo ? 'Trocar logo' : 'Colocar logo'}</label><input id="n-logo" class="escondido" type="file" accept="image/*"><small>Não é obrigatória, mas com a logo fica mais fácil a empresa ser aprovada. Pode ser uma foto da fachada.</small></div></div><label class="todo">Nome que aparece nos anúncios<input id="n-nome" required minlength="2" maxlength="60" value="${esc(e.nome.slice(0, 60))}"></label>
        <label>Telefone da empresa<input id="n-tel" type="tel" required maxlength="20" value="${esc(e.telefone ? fone(e.telefone) : '')}"></label><label>E-mail da empresa<input id="n-email" type="email" required maxlength="120" value="${esc(e.email)}"></label>
        <p class="fraco todo">Nos anúncios aparecem só o nome e a logo. Trocar um dos dois passa por nova conferência. CNPJ, endereço, telefone e e-mail ficam com você e com o responsável pelo app, que confere o cadastro.</p>
        ${e.nova ? '<label class="marcar todo"><input type="checkbox" required><span>Sou responsável por esta empresa ou tenho autorização para cadastrar.</span></label>' : ''}<button class="todo">${e.nova ? 'Cadastrar empresa' : 'Salvar'}</button></form>` : '<div class="recusado"><b>Este CNPJ não está ativo na Receita</b><p>Só empresas ativas podem se cadastrar.</p></div>'}
      ${e.nova || e.estado === 'recusada' ? '' : verPlanos(e)}<section class="cartao conta">${e.nova ? '<button type="button" data-acao="outro-cnpj">Não é esta empresa? Buscar outro CNPJ</button>' + depois : '<a class="botao" href="./?p=anunciar">Anunciar pela empresa</a><button type="button" class="perigo" data-acao="excluir-empresa">Excluir empresa</button>'}</section></div>`];
  },
  async pronto() {
    cabecalho('Cadastro pronto', 'Seu cadastro está pronto.');
    const v = sessionStorage.getItem('volta'), trab = perfil.papel !== 'contratar';
    const destino = v && !/p=(perfil|senha|pronto|entrar)/.test(v) ? './' + v : './'; // volta para a vaga ou para o anúncio que a pessoa estava abrindo
    sessionStorage.removeItem('volta'); sessionStorage.removeItem('motivo');
    return [`<div class="quiz pronto"><p class="festa" aria-hidden="true">🎉</p><h1>Tudo pronto, ${esc(perfil.nome.split(' ')[0])}!</h1><p>${trab ? 'Agora é só escolher um trabalho e tocar em "Quero esse serviço". Com foto e uma boa descrição, você chama mais atenção.' : 'Agora é só criar seu anúncio. Quem se interessar aparece em "Meus".'}</p>
      ${instalado() ? '' : `<section class="cartao baixe" id="baixe"><img src="icones/icone-192.png?v=2" alt="" width="64" height="64"><h2>Baixe o aplicativo</h2><p>${trab ? 'Com ele, você recebe no celular as notificações de novas diárias e vagas de emprego.' : 'Com ele, você recebe no celular a notificação quando alguém se candidatar ao seu anúncio.'}</p><button type="button" data-acao="baixar-ja">Baixar aplicativo</button></section>`}
      <div class="quiz-lista"><a class="botao${instalado() ? '' : ' claro'}" href="${esc(destino)}">${instalado() ? 'Continuar' : 'Continuar sem baixar'}</a></div></div>`];

  },
  async anunciar(id) {
    cabecalho('Anunciar', 'Anuncie uma diária ou um emprego.');
    await Promise.all([carregarAreas(), carregarCidades()]);
    let v = { forma: 'rapido', semanas: 1, pessoas: 1, quem: perfil.papel === 'trabalhar' ? '' : perfil.nome };
    const emp = await rpc('minha_empresa'); if (emp && emp.estado !== 'recusada') v.quem = emp.nome;
    if (id) { v = (await rpc('minhas_vagas')).find(x => x.id === id); if (!v) return [vazio('Anúncio não encontrado.', './?p=meus', 'Ver meus anúncios')]; }
    const era = id ? v.forma : '', rapido = await rpc('posso_rapido', { qual: id || null }), formas = Object.entries(FORMAS).filter(([k]) => k !== 'rapido' || rapido === 'livre');
    if (rapido !== 'livre' && v.forma === 'rapido') v.forma = 'diaria';
    const [ano, mes] = hoje().split('-').map(Number), volta = new Date(ano, mes, 1).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1º ');
    const semRapido = rapido === 'usado' ? `<p class="sem-rapido">Você já usou o Serviço rápido deste mês. O próximo é liberado em ${volta}. Até lá, use Diária.</p>` : rapido === 'empresa' && era === 'rapido' ? '<p class="sem-rapido">O Serviço rápido é só para pessoa física. Empresas usam Diária ou Emprego.</p>' : '';
    const inicio = v.inicio && v.inicio >= hoje() ? v.inicio : '';
    return [`<form id="f-vaga" class="form estreito" data-id="${esc(id || '')}"><h1 class="todo">${id ? 'Editar anúncio' : 'Anunciar'}</h1>${v.estado === 'recusada' ? `<div class="recusado todo"><b>O que corrigir</b><p class="texto">${esc(v.motivo || 'Confira as regras de uso.')}</p></div>` : ''}
      <fieldset class="todo grupo"><legend>O que você vai anunciar?</legend><div class="linhas">${formas.map(([k, [nome, , figura, curta]]) => opcao('forma', k, v.forma === k, `<i aria-hidden="true">${figura}</i><span><b>${nome}</b><small>${curta}</small></span>`)).join('')}</div>${semRapido}<p class="fraco" id="v-explica" aria-live="polite"></p></fieldset>
      <fieldset class="todo grupo"><legend id="v-area-t">Qual é a área?</legend><div class="tijolos">${[...new Set([...areas.map(a => a.area), ...(v.tipo ? [v.tipo] : [])])].map(t => opcao('tipo', t, t === v.tipo, figura(t))).join('')}</div></fieldset>
      <fieldset class="todo grupo" id="v-servicos" data-atual="${esc(id ? v.servico || 'Outro' : '')}" data-antigo="${esc(id ? v.servico || 'Outro' : '')}" data-area="${esc(v.tipo || '')}" data-era="${era}" hidden><legend id="v-qual"></legend><div class="fichas"></div></fieldset>
      <label class="todo" id="v-titulo-l">Título do anúncio<input id="v-titulo" required minlength="3" maxlength="60" placeholder="Ex.: Eletricista para trocar a fiação da casa" value="${esc(v.titulo)}"></label>
      <label>Seu nome ou da empresa${emp ? `<small>Para sair como empresa, use ${esc(emp.nome)}.</small>` : ''}<input id="v-quem" required minlength="2" maxlength="60" value="${esc(v.quem)}"></label>
      <p class="todo cidade-anuncio">Este anúncio ${id ? 'é de' : 'vai para'} <b>${esc(nomeCidade(v.cidade || cidadeAtual()))}</b>.${id ? '' : ' Para mudar, toque em Trocar na aba Início.'}</p>
      <label>Bairro ou região<input id="v-lugar" required minlength="2" maxlength="80" placeholder="Ex.: Centro, ou zona rural a 15 km" value="${esc(v.lugar)}"></label>
      <fieldset class="todo ponto"><legend>Localização no mapa (se quiser)</legend><p class="fraco">Se você está no local do serviço, toque no botão. Só quem for contratado vê o ponto exato. Os outros veem só o bairro ou a região.</p><input id="v-ponto" type="hidden"><button type="button" class="claro" id="v-ponto-usar" data-acao="usar-ponto">Usar minha localização</button><div id="v-ponto-ver" aria-live="polite"></div>
        <details><summary>Não estou no local</summary><label>Coordenadas do Google Maps<small>No Google Maps, segure o dedo sobre o lugar, copie os números que aparecem e cole aqui.</small><input id="v-ponto-colar" autocomplete="off" maxlength="200" placeholder="Ex.: -12.44510, -64.22750"></label></details></fieldset>
      <label data-forma="diaria">Data de início (se já souber)<input id="v-inicio" type="date" min="${hoje()}" value="${inicio}"></label>
      <label data-forma="diaria">Quantos dias (se já souber)<input id="v-dias" type="number" min="1" max="60" inputmode="numeric" value="${esc(v.dias)}"></label>
      <label class="todo" data-forma="emprego">Horário de trabalho<input id="v-horario" required minlength="3" maxlength="80" placeholder="Ex.: Segunda a sexta, das 8h às 18h" value="${esc(v.horario)}"></label>
      <fieldset class="todo grupo" id="v-cobrancas" data-forma="diaria emprego" data-atual="${esc(v.cobranca || '')}"><legend id="v-pagar"></legend><div class="fichas"></div></fieldset>
      <label id="v-valor-l"><span id="v-valor-t"></span><input id="v-valor" class="moeda" type="text" inputmode="decimal" autocomplete="off" maxlength="12" placeholder="0,00" value="${v.valor == null ? '' : esc(Number(v.valor).toLocaleString('pt-BR', { minimumFractionDigits: 2 }))}"></label>
      <label data-forma="diaria emprego">Quantas pessoas<input id="v-pessoas" type="number" min="1" max="100" required inputmode="numeric" value="${esc(v.pessoas)}"></label>
      <fieldset class="todo grupo" data-forma="diaria emprego"><legend>O que está incluído? <small>Se tiver</small></legend><div class="fichas">${opcao('almoco', '1', v.almoco, '🍽️ Almoço', 'type="checkbox" id="v-almoco"')}${opcao('transporte', '1', v.transporte, '🚗 Transporte', 'type="checkbox" id="v-transporte"')}</div></fieldset>
      <label class="todo"><span id="v-det-t"></span><small id="v-det-s"></small><textarea id="v-detalhes" rows="5" required maxlength="1500" aria-describedby="v-falta">${esc(v.detalhes)}</textarea></label><p class="todo fraco" id="v-falta"></p>
      <fieldset class="todo grupo"><legend>Quanto tempo no ar?</legend>${GRATIS ? '<p class="bom">Grátis no lançamento. Os preços abaixo valem depois, e avisamos antes de cobrar.</p>' : '<p class="fraco">Você só paga depois que o anúncio for aceito.</p>'}
        <p class="preco-unico" data-forma="rapido"><b>3 dias no ar</b><span>${dinheiro(PRECO_RAPIDO)}</span></p><div class="planos" data-forma="diaria emprego">${[['Normal', false], ['Urgente, no topo da lista', true]].map(([n, u]) => `<div><h3>${n}</h3><div class="trio">${[1, 2, 3].map(s => opcao('plano', s + (u ? 'u' : ''), v.semanas === s && !!v.urgente === u, `<b>${plural(s, 'semana', 'semanas')}</b><small></small>`)).join('')}</div></div>`).join('')}</div><p class="fraco" id="v-dica" aria-live="polite"></p></fieldset>
      <label class="marcar todo"><input id="v-ok" type="checkbox" required>O anúncio é real, é para maiores de 18 anos e vou cumprir a lei na contratação.</label>
      <div class="todo largo-p"><p class="fraco">${GRATIS ? 'Você não paga nada agora. ' : ''}O anúncio passa por uma análise de 15 a 30 minutos${GRATIS ? ' antes de aparecer' : '. Depois de aceito, você paga por Pix e ele vai ao ar'}.</p><div><button>${id ? 'Salvar e enviar para conferência' : 'Enviar anúncio'}</button></div></div></form>`, () => { ajustarForma(); contarLetras(); marcarPonto(v.ponto); }];
  },
  async avisos() {
    cabecalho('Notificações', 'Suas notificações.');
    const l = await rpc('meus_avisos');
    if (l.some(a => a.novo)) rpc('avisos_vistos', { ate: l[0].quando }).then(atualizarNovas, e => console.warn(e));
    const figuras = { trabalho: '💼', candidato: '🙋', mensagem: '💬', contrato: '🎉', 'no-ar': '✅', recusada: '⚠️', pagamento: '💰', empresa: '🏢' };
    return [`<div class="estreito"><h1>Notificações</h1>${CONVITE}${l.length ? `<ul class="notificacoes">${l.map(a => `<li><a href="${esc(a.link)}"${a.novo ? ' class="novo"' : ''}><i aria-hidden="true">${figuras[a.tipo] || '🔔'}</i><span><b>${esc(a.titulo)}</b><span class="texto">${esc(a.corpo)}</span><small>${a.novo ? 'Nova, ' : ''}${horaMsg(a.quando)}</small></span></a></li>`).join('')}</ul>` : '<div class="vazio"><p>Nenhuma notificação ainda. Aqui você vê mensagens, candidatos, respostas dos seus anúncios e trabalhos novos.</p></div>'}</div>`, mostrarConvite];
  },
  async meus() {
    cabecalho('Meus anúncios e candidaturas', 'Seus anúncios e candidaturas.');
    const [an, ca, emp] = await Promise.all([rpc('minhas_vagas'), rpc('minhas_candidaturas'), rpc('minha_empresa')]), pl = emp?.plano;
    const vence = pl?.plano && !pl.pedido && diasAte(pl.ate) <= 5 ? `<div class="analise aviso-plano"><b>${pl.ativo ? `Seu plano vence em ${diaMes(pl.ate)}` : 'Seu plano da empresa venceu'}</b><p>Renove para manter o selo de empresa verificada.</p><a class="botao claro" href="./?p=empresa">Ver plano</a></div>` : '';
    const estado = v => v.estado === 'analise' ? '<div class="analise"><b>Em análise</b><p>A resposta sai dentro de 15 a 30 minutos.</p></div>' : v.estado === 'pagamento' ? pagar(v) : v.estado === 'recusada' ? `<div class="recusado"><b>Anúncio não aprovado</b><p class="texto">${esc(v.motivo || 'Confira as regras de uso.')}</p><p>Corrija e envie de novo.</p></div>` : v.no_ar ? `<p class="bom">No ar${v.inicio ? '' : ' até ' + new Date(v.ate).toLocaleDateString('pt-BR')}</p>` : v.estado === 'encerrada' ? `<p class="${contratados(v) ? 'bom' : 'fraco'}">${contratados(v) ? 'Contratação fechada. O anúncio saiu do ar.' : 'Encerrado'}</p>` : '<p class="fraco">Fora do ar: a data ou o prazo acabou. Edite para anunciar de novo.</p>';
    const contratados = v => v.candidatos.filter(c => c.contratado).length, podeContratar = v => ['aberta', 'encerrada'].includes(v.estado) && contratados(v) < v.pessoas;
    const pessoa = (c, v) => `<div class="pessoa"><div class="ficha">${avatar(c.id, c.empresa || c.nome, c.foto)}<div><h4>${esc(c.empresa || c.nome)}</h4><p class="fraco">${c.empresa ? `Empresa. Responsável: ${esc(c.nome)}` : sexoIdade(c.sexo, c.idade) || 'Pessoa física'}</p>${notaDe(c.nota)}${c.contratado ? '<p class="bom">Contratado</p>' : ''}</div></div>${c.mensagem ? `<p class="recado texto">${esc(c.mensagem)}</p>` : ''}${c.sobre ? `<p class="texto">${esc(c.sobre)}</p>` : ''}${c.whatsapp ? `<p class="fraco">${esc(fone(c.whatsapp))}${c.email ? `<br>${esc(c.email)}` : ''}</p>` : ''}<div class="acoes">${botaoConversa(v.id, c.id, c.novas, true)}${c.contratado ? botaoZap(c.whatsapp, c.nome, v.titulo) : podeContratar(v) ? botaoContratar(v.id, c.id, c.empresa || c.nome) : ''}</div>${avaliacao(c.avaliar, v.id, c.id, c.empresa || c.nome)}</div>`;
    const A = `<section class="secao"><h2>Meus anúncios</h2>${an.length ? `<div class="grade">${an.map(v => `<article class="cartao"><h3>${esc(v.titulo)}</h3>${estado(v)}<p>${esc(v.lugar)}. ${quando(v)}.</p><p><b>${plural(v.candidatos.length, 'candidato', 'candidatos')}${v.pessoas > 1 && contratados(v) ? `, ${contratados(v)} de ${v.pessoas} contratados` : ''}</b></p>${v.candidatos.map(c => pessoa(c, v)).join('')}${v.estado === 'encerrada' || v.pagamento?.avisou ? '' : `<div class="acoes">${v.no_ar ? compartilhar(v) : ''}<a class="botao${v.estado === 'recusada' ? '' : ' claro'}" href="./?p=anunciar&id=${esc(v.id)}">${v.estado === 'recusada' ? 'Corrigir anúncio' : 'Editar'}</a><button class="claro" data-acao="encerrar" data-id="${esc(v.id)}">Encerrar</button></div>`}</article>`).join('')}</div>` : vazio('Você ainda não anunciou nenhum serviço.', './?p=anunciar', 'Anunciar')}</section>`;
    const K = `<section class="secao"><h2>Minhas candidaturas</h2>${ca.length ? `<div class="grade">${ca.map(v => `<article class="cartao">${resumo(v)}<p class="${v.no_ar || v.contratado ? 'bom' : 'fraco'}">${v.contratado ? '🎉 Parabéns, você foi contratado!' : v.no_ar ? 'Candidatura enviada' + (v.como === 'pj' ? ' como empresa' : '') : 'Vaga fora do ar'}</p><div class="acoes">${v.contratado ? botaoZap(v.whatsapp, v.quem, v.titulo) + botaoMapa(v.ponto) : ''}${botaoConversa(v.id, user.id, v.novas, v.contratado)}${v.contratado ? '' : `<button class="claro" data-acao="desistir" data-id="${esc(v.id)}">Retirar candidatura</button>`}</div>${avaliacao(v.avaliar, v.id, user.id, v.quem)}</article>`).join('')}</div>` : vazio('Você ainda não se candidatou a nenhuma vaga.', './', 'Ver vagas abertas')}</section>`;
    return [`<h1>Meus anúncios e candidaturas</h1>${vence}${an.length || ca.length ? CONVITE : ''}${perfil.papel === 'contratar' ? A + K : K + A}`, () => { mostrarFotos(); mostrarConvite(); }];
  },
  async conversa() {
    const c = await rpc('conversa', lerConversa()), l = [...(c.inicial ? [{ ...c.inicial, id: 0 }] : []), ...c.mensagens];
    cabecalho('Conversa', 'Conversa sobre o anúncio.');
    return [`<section class="conversa"><div class="conversa-topo"><a class="botao claro" href="./?p=meus">Voltar</a><div><h1>${esc(c.nome)}</h1><p class="fraco">${esc(c.titulo)}</p>${notaDe(c.nota)}</div><button type="button" class="claro" data-acao="denunciar-conversa">Denunciar</button></div><div id="acordo" class="faixa-acordo" hidden></div>${CONVITE}
      <ol id="mensagens" role="log" aria-label="Mensagens" tabindex="0">${l.length ? l.map(balao).join('') : ''}</ol>${l.length ? '' : '<p class="fraco" id="conversa-vazia">Nenhuma mensagem ainda. Diga oi e combine os detalhes.</p>'}
      ${c.fechada ? '<p class="aviso">Esta pessoa não está mais no Trampo Certo.</p>' : `<form id="f-mensagem"><textarea id="m-texto" aria-label="Sua mensagem" rows="1" maxlength="1000" required placeholder="Escreva sua mensagem"></textarea><button>Enviar</button></form>`}
      <p id="restam" class="aviso" role="status" hidden></p><p class="fraco">Só mensagens de texto. O WhatsApp é liberado depois de contratar. Nunca pague para conseguir uma vaga.</p></section>`, () => {
      mostrarAcordo(c); const m = $('#mensagens'); m.scrollTop = m.scrollHeight; mostrarConvite(); atualizarNovas();
      relogioConversa = setInterval(() => { if (document.visibilityState === 'visible') buscarMensagens().catch(e => console.warn(e)); }, 5000);
    }];
  },
  async ajuda() {
    cabecalho('Como funciona', 'Como usar o Trampo Certo em 3 passos, para quem quer trabalhar e para quem quer contratar, e as dúvidas mais comuns.', '?p=ajuda');
    const passos = {
      trabalhar: [['Encontre um serviço', 'Veja os anúncios, escolha um e toque para se candidatar. Conte o que você sabe fazer.'], ['Converse pelo chat', 'Combine valor, horário, transporte e comida com quem anunciou.'], ['Feche e faça o serviço', 'Quando contratarem você, chega um aviso e o WhatsApp é liberado. No fim, cada um dá uma nota para o outro.']],
      contratar: [['Anuncie o serviço', `Diga o que precisa, onde, quando e quanto paga. O anúncio passa por uma conferência de 15 a 30 minutos${GRATIS ? '' : ' e você paga por Pix depois de aceito'}.`], ['Escolha a pessoa', 'Veja o perfil e a nota de quem se candidatou e tire as dúvidas pelo chat.'], ['Toque em Contratar', 'A pessoa é avisada e o WhatsApp é liberado para os dois. No fim, cada um dá uma nota para o outro.']] };
    const botao = { trabalhar: ['./', 'Ver serviços abertos'], contratar: ['./?p=anunciar', 'Criar um anúncio'] }, pedido = new URLSearchParams(location.search).get('quero'), abre = OBJETIVOS.includes(pedido) ? pedido : OBJETIVOS.includes(perfil?.papel) ? perfil.papel : '';
    const seguir = k => perfil ? `<a class="botao" href="${botao[k][0]}">${botao[k][1]}</a>` : `<div class="acoes"><button type="button" data-acao="cadastrar" data-id="${k}">${user ? 'Continuar meu cadastro' : `Criar cadastro para ${k}`}</button>${user ? '' : '<a class="botao claro" href="./?p=entrar&login=1">Já tenho cadastro</a>'}</div>`;
    const duvidas = [
      ['É grátis?', `Para quem quer trabalhar, sim: ver os anúncios e se candidatar não custa nada. ${GRATIS ? 'Para quem anuncia, também é grátis no lançamento. Vamos avisar antes de começar a cobrar.' : 'Quem anuncia paga por Pix, só depois que o anúncio é aceito. Os valores estão nas <a href="./?p=regras">Regras de uso</a>.'}`],
      ['Como recebo pelo serviço?', 'Quem contratou paga direto para você, do jeito que os dois combinarem: Pix, dinheiro ou outra forma. O Trampo Certo não recebe nem guarda esse dinheiro. Combine o valor e o dia do pagamento antes de começar.'],
      ['Quem vê meu WhatsApp?', 'Seu número não aparece no anúncio nem na candidatura. Ele só é liberado entre você e a outra pessoa quando a contratação é fechada. O responsável pelo app vê o contato de quem anuncia, para conferir.'],
      ['Preciso pagar para conseguir uma vaga?', 'Não. Se alguém pedir dinheiro, não pague. Abra o anúncio ou a conversa e toque em Denunciar.'],
      ['Como funciona a nota?', 'Depois da contratação, cada um dá de 1 a 5 estrelas para o outro: no último dia da diária e depois de 7 dias no emprego. Os outros veem só a média e o total de avaliações.'],
      ['Preciso ter CNPJ para anunciar?', 'Não. Qualquer pessoa com 18 anos ou mais pode anunciar um serviço. No cadastro, você escolhe se vai contratar como pessoa física ou como empresa. Só empresa precisa de CNPJ, e MEI também pode.'],
      ['Como fico sabendo de serviço novo?', 'No Perfil, escolha os trabalhos que você quer e toque em Ativar avisos. O celular avisa quando sair um anúncio.']];
    return [`<div class="ajuda estreito"><h1>Como funciona</h1><p>Escolha uma opção para ver os 3 passos.</p>${escolherObjetivo(abre)}
      ${Object.entries(passos).map(([k, l]) => `<section class="cartao" data-ajuda="${k}" aria-label="${PAPEIS[k][1]}" ${k === abre ? '' : 'hidden'}><ol class="passos">${l.map(([t, x]) => `<li><div><h2>${t}</h2><p>${x}</p></div></li>`).join('')}</ol>${seguir(k)}</section>`).join('')}
      <section class="duvidas"><h2>Dúvidas frequentes</h2>${duvidas.map(([p, r]) => `<details><summary>${p}</summary><p>${r}</p></details>`).join('')}</section></div>`, () => { if (pedido && abre) $(`[data-ajuda=${abre}]`).scrollIntoView({ block: 'center' }); }];
  },
  async regras() {
    await carregarAreas().catch(() => { });
    cabecalho('Regras de uso', 'Regras de uso do Trampo Certo.', '?p=regras');
    return [`<article class="leitura estreito"><h1>Regras de uso</h1>${dono()}
      <p>O app aproxima quem precisa de um serviço de quem quer trabalhar. Não contratamos, não pagamos e não intermediamos o trabalho: o acordo é entre as duas pessoas.</p>
      <h2>Para todos</h2><ul><li>É preciso ter 18 anos ou mais.</li><li>Use dados verdadeiros e trate as pessoas com respeito, inclusive nas mensagens.</li><li>Não conferimos documentos nem antecedentes. Peça referências, principalmente para cuidar de crianças e idosos.</li></ul>
      <h2>Para quem contrata</h2><ul><li>Anuncie apenas serviços reais e legais, com valor e condições verdadeiros.</li><li>É proibido cobrar qualquer valor do candidato.</li><li>É proibido escolher por cor, raça, sexo, idade, religião, estado civil, gravidez, deficiência ou orientação sexual, salvo quando a lei permitir.</li><li>Diária é trabalho de vez em quando. Em casa de família, mais de 2 dias por semana na mesma casa já é emprego doméstico, com carteira assinada.</li><li>Vaga de emprego é com carteira assinada.</li><li>Registro, segurança, pagamento e impostos são responsabilidade de quem contrata. Mesmo um serviço curto, inclusive na roça, pode exigir registro. Na dúvida, fale com um contador.</li><li>Use os dados dos candidatos só para aquela vaga.</li></ul>
      <h2>Para quem trabalha</h2><ul><li>Combine valor, horário, transporte e alimentação antes de ir.</li><li>Nunca pague para conseguir uma vaga. Avise alguém de confiança para onde você vai.</li></ul>
      <h2>Contratação</h2><ul><li>Converse e feche o acordo pelo app. Antes da resposta, quem se candidatou pode mandar até 3 mensagens.</li><li>Ao tocar em Contratar, a pessoa é avisada e o WhatsApp é liberado para os dois. O anúncio sai do ar quando as vagas dele são preenchidas.</li><li>Depois do serviço, cada um pode dar de 1 a 5 estrelas para o outro. Seja justo: a nota deve falar só do serviço. Combinar notas falsas pode levar a bloqueio.</li></ul><h2>Anúncios</h2><ul><li>Todo anúncio passa por conferência e pode ser recusado ou retirado se quebrar as regras.</li><li>Quem quebrar as regras pode ser bloqueado.</li>${RAPIDO ? `<li>Serviço rápido: ${dinheiro(PRECO_RAPIDO)}, 3 dias no ar. É só para pessoa física, 1 por mês. Depois dele, use Diária.</li>` : ''}${[['diaria', 'Diária'], ['emprego', 'Emprego']].map(([k, nome]) => `<li>${nome}: ${[1, 2, 3].map(s => `${plural(s, 'semana', 'semanas')} por ${dinheiro(PRECOS[k][s][0])}, ou ${dinheiro(PRECOS[k][s][1])} no urgente`).join('; ')}.</li>`).join('')}<li>Plano ${PLANO.nome} para empresas: ${dinheiro(PLANO.valor)} por 30 dias, com selo de verificada e ${PLANO.anuncios} anúncios por mês, até ${PLANO.urgentes} deles urgentes. Os anúncios não acumulam de um mês para o outro, e o plano não renova sozinho.</li><li>O selo de empresa verificada aparece para quem tem o CNPJ conferido e um plano mensal ativo.</li>${GRATIS ? '<li>No lançamento, anunciar é grátis. Avisaremos antes de começar a cobrar.</li>' : '<li>O pagamento é por Pix, só depois que o anúncio for aceito. Ele vai ao ar quando o pagamento for confirmado.</li>'}<li>O tempo conta a partir da entrada no ar. Diárias saem da lista depois da data de início.</li></ul><p class="fraco">Atualizado em 24 de dezembro de 2026.</p></article>`];
  },
  async privacidade() {
    cabecalho('Privacidade', 'Como o Trampo Certo usa seus dados.', '?p=privacidade');
    return [`<article class="leitura estreito"><h1>Privacidade</h1>${dono()}
      <h2>O que guardamos</h2><ul><li>E-mail, senha (guardada em código, ninguém consegue ler), nome, WhatsApp, cidade e, se for o caso, nome da empresa.</li><li>De quem cadastra empresa: CNPJ e os dados públicos dela na Receita (nome, atividade, endereço, telefone e e-mail), além da logo, se colocar.</li><li>De quem marca o local do serviço: o ponto no mapa. O app só lê a localização quando você toca no botão, e o ponto é apagado se você tirar ou excluir a conta.</li><li>Foto e descrição, se você quiser informar.</li><li>Sexo, se quiser dizer. Não aparece nos anúncios, só para quem recebe sua candidatura.</li><li>Data de nascimento de quem quer trabalhar. Para quem anunciou, aparece só a idade.</li><li>Seus anúncios, candidaturas, mensagens e denúncias.</li><li>As notas que você deu e recebeu depois dos serviços.</li><li>Quantos celulares têm o app, com um número sorteado que não mostra de quem é.</li></ul>
      <h2>Para que usamos</h2><p>Para você entrar no app, publicar anúncios e se candidatar, e para evitar golpes. Não vendemos seus dados.</p>
      <h2>Quem vê</h2><ul><li>O anúncio aprovado é público, inclusive no Google. O WhatsApp e o e-mail de quem anuncia não aparecem nele. O WhatsApp e o ponto exato no mapa só aparecem para quem foi contratado. A quantidade de candidatos aparece, mas não quem são.</li><li>Seu nome, foto, sexo, idade e descrição só aparecem para quem anunciou a vaga em que você se candidatou. Seu WhatsApp e e-mail só aparecem para essa pessoa se ela contratar você.</li><li>A média das suas notas e o total de avaliações aparecem nos seus anúncios, que são públicos, e para quem recebe sua candidatura ou conversa com você. Não mostramos quem deu cada nota, mas, com poucas avaliações, dá para imaginar.</li><li>As mensagens só aparecem para as duas pessoas da conversa. Se uma delas denunciar, o responsável recebe uma cópia para conferir.</li><li>O responsável pelo app vê os anúncios, as denúncias e o contato de quem anunciou.</li><li>Da empresa cadastrada, aparecem nos anúncios só o nome e o selo. O responsável pelo app vê os outros dados para conferir. O CNPJ é enviado a serviços públicos de consulta (BrasilAPI, Minha Receita e CNPJ.ws).</li><li>Usamos empresas de tecnologia para hospedar o app, guardar os dados e enviar os códigos por e-mail. Elas podem usar servidores fora do Brasil.</li></ul>
      <h2>Por quanto tempo</h2><p>Enquanto sua conta existir. Anúncios fora do ar são apagados depois de cerca de 6 meses, junto com as candidaturas e conversas. Retirar a candidatura também apaga a conversa. As notas ficam até uma das duas contas ser excluída. A cópia de uma conversa denunciada fica até o anúncio ser apagado.</p>
      <h2>Seus direitos</h2><p>No Perfil, você pode corrigir seus dados, apagar a foto ou excluir a conta na hora. Também pode pedir acesso ou tirar dúvidas pelo contato acima.</p><p class="fraco">Atualizado em 24 de dezembro de 2026.</p></article>`];
  },
};
const dono = () => `<p>Responsável: <b>${esc(C.responsavel || 'a definir antes de abrir o app')}</b>. Contato: <b>${esc(C.contato || 'a definir antes de abrir o app')}</b>.</p>`;

// dinheiro: a pessoa digita 1500 e aparece 1.500,00. Os centavos só mudam se ela tocar depois da vírgula
const lerMoeda = t => t.trim() ? Number(t.replace(/\./g, '').replace(',', '.')) : '';
function ajustarMoeda(i, apagou) {
  const antes = i.dataset.antes || '', t = i.value, pos = i.selectionStart ?? t.length;
  if (!t.includes(',') && antes.includes(',') && apagou && t) { i.value = antes; const p = antes.indexOf(','); return i.setSelectionRange(p, p); } // apagou a vírgula: ela volta
  let [r, ...c] = (t.includes(',') ? t : t.replace(/\.(\d{1,2})$/, ',$1')).split(','); const centavos = pos > r.length;
  c = c.join('').replace(/\D/g, ''); const cAntes = centavos ? t.slice(r.length, pos).replace(/\D/g, '').length : 0, rAntes = r.slice(0, pos).replace(/\D/g, '').replace(/^0+/, '').length;
  r = r.replace(/\D/g, '').replace(/^0+/, '').slice(0, 5); c = c.length > 2 && cAntes === c.length ? c.slice(-2) : (c + '00').slice(0, 2);
  if (!r && !Number(c) && !centavos) { i.value = i.dataset.antes = ''; return; }
  const inteiro = Number(r || 0).toLocaleString('pt-BR'); i.value = i.dataset.antes = inteiro + ',' + c;
  let p = inteiro.length + 1 + Math.min(cAntes, 2);
  if (!centavos) { p = 0; for (let n = 0; p < inteiro.length && n < rAntes; p++) if (inteiro[p] !== '.') n++; if (!r) p = inteiro.length; }
  i.setSelectionRange(p, p);
}
// serviços da área escolhida na página inicial
// serviços de uma área; em cada tipo de anúncio, só os que o responsável ligou no painel
const servicosDe = (area, forma) => { const a = areas.find(x => x.area === area); return a?.[{ rapido: 'rapidos', diaria: 'diarias', emprego: 'empregos' }[forma]] || a?.servicos || []; };
function listarServicos() {
  document.querySelectorAll('.filtros [data-acao=area]').forEach(b => { b.hidden = !servicosDe(b.dataset.id, formaVista).length; });
  if (!servicosDe(areaVista, formaVista).length) { areaVista = ''; apertar('area', null); }
  const s = servicosDe(areaVista, formaVista), c = $('#f-servicos'); if (!s.includes(servicoVisto)) servicoVisto = '';
  c.hidden = !s.length; c.innerHTML = `<h3 id="f-qual">Qual serviço${areaVista === 'Outros' ? "" : " de " + esc(areaVista)}?</h3><div class="abas">` + ['', ...s].map(x => `<button type="button" class="claro" data-acao="servico" data-id="${esc(x)}" aria-pressed="${x === servicoVisto}">${x ? esc(x) : 'Todos'}</button>`).join('') + '</div>';
}
function apertar(acao, valor) { document.querySelectorAll(`.filtros [data-acao=${acao}]`).forEach(b => b.setAttribute('aria-pressed', b.dataset.id === valor)); }
// anúncio: a área escolhida define os serviços e o exemplo de descrição
function ajustarArea() {
  const f = marcado('forma'), c = $('#v-servicos'), o = c.dataset, antes = marcado('servico') || o.atual; o.atual = '';
  const doAnuncio = area => area === o.area && f === o.era; // o que o anúncio já tinha continua na lista, mesmo se saiu do painel
  document.querySelectorAll('#f-vaga [name=tipo]').forEach(i => { const some = !servicosDe(i.value, f).length && !doAnuncio(i.value); i.closest('label').hidden = some; if (some) i.checked = false; });
  $('#v-area-t').textContent = document.querySelector('#f-vaga label:not([hidden]) > [name=tipo]') ? 'Qual é a área?' : 'Este tipo de anúncio não está disponível agora. Escolha outro acima.';
  const a = marcado('tipo'), lista = [...new Set([...servicosDe(a, f), ...(doAnuncio(a) ? [o.antigo] : []), ...(f === 'rapido' ? [] : ['Outro'])])];
  c.hidden = !a; c.querySelector('.fichas').innerHTML = a ? lista.map(x => opcao('servico', x, x === antes, esc(x))).join('') : '';
  ajustarExemplo();
}
function ajustarExemplo() { const a = marcado('tipo'); $('#v-detalhes').placeholder = marcado('forma') === 'rapido' ? EXEMPLOS_RAPIDOS[a] || 'Ex.: Conte em poucas palavras o que precisa.' : EXEMPLOS[a] || EXEMPLO; }
// o serviço escolhido vira o título, se a pessoa ainda não escreveu outro
function sugerirTitulo() {
  const s = marcado('servico'), t = $('#v-titulo');
  if (!t.value.trim() || t.value === t.dataset.sugerido) t.value = t.dataset.sugerido = s === 'Outro' ? '' : s;
  mostrarTitulo();
}
// no serviço rápido, o nome do serviço já é o título. Só "Outro" pede para escrever
function mostrarTitulo() { const s = marcado('servico'), x = marcado('forma') === 'rapido' && s !== 'Outro'; $('#v-titulo-l').hidden = $('#v-titulo').disabled = x; }
function contarLetras() {
  const n = $('#v-detalhes').value.trim().length;
  $('#v-falta').textContent = !n || n >= MINIMO ? '' : 'Escreva mais um pouquinho.';
}
function filtrar() {
  const q = sem($('#busca').value.trim()), t = areaVista, s = servicoVisto, f = formaVista;
  const r = vagas.filter(v => (!t || v.tipo === t) && (!s || v.servico === s) && (!f || v.forma === f) && sem([v.titulo, v.tipo, v.servico || '', v.lugar, v.detalhes, v.quem].join(' ')).includes(q));
  $('#titulo-lista').textContent = s || t || ({ rapido: 'Serviços rápidos', diaria: 'Diárias abertas', emprego: 'Empregos abertos' }[f] || 'Anúncios abertos'); $('#limpar').hidden = !(q || t || f);
  $('#conta').textContent = plural(r.length, 'anúncio', 'anúncios');
  $('#lista').innerHTML = r.map(v => `<article class="cartao">${resumo(v)}<div class="acoes"><a class="botao" href="./?vaga=${esc(v.id)}">${proprios.has(v.id) ? 'Ver meu anúncio' : 'Ver e se candidatar'}</a></div></article>`).join('') || (vagas.length ? vazio('Nada por aqui ainda. Tente outra área ou limpe os filtros.') : vazio('Ainda não há anúncios abertos.'));
  mostrarLogos();
}
// mostra só os campos da escolha: quem só contrata não vê os de trabalho
function ajustarPerfil() {
  const f = $('#f-perfil'); if (!f) return;
  const trabalha = f.papel.value !== 'contratar', pj = trabalha && $('#p-pj').checked;
  f.querySelectorAll('[data-ver]').forEach(x => { x.hidden = !(x.dataset.ver === 'trabalhar-pj' ? pj : trabalha); });
  $('#p-sexo').required = trabalha; $('#p-nasc').disabled = !trabalha; // campo escondido não pode travar o Salvar
  f.querySelectorAll('.p-empresa').forEach(x => { x.required = !(x.disabled = !pj); });
}
function ajustarValor() { // a combinar não pede valor
  const x = marcado('forma') === 'rapido' || marcado('cobranca') === 'combinar', i = $('#v-valor'); $('#v-valor-l').hidden = i.disabled = x; i.required = !x; if (x) i.value = '';
}
function ajustarForma() {
  const f = marcado('forma'), d = f === 'diaria', r = f === 'rapido'; ajustarArea();
  document.querySelectorAll('#f-vaga [data-forma]').forEach(x => { x.hidden = !x.dataset.forma.split(' ').includes(f); (x.matches('fieldset') ? [x] : x.querySelectorAll('input')).forEach(i => { i.disabled = x.hidden; }); });
  $('#v-explica').textContent = FORMAS[f][4]; $('#v-qual').textContent = f === 'emprego' ? 'Qual é a função?' : 'Qual serviço?';
  $('#v-pagar').textContent = d ? 'Como vai pagar?' : 'Qual é o salário?'; $('#v-valor-t').textContent = d ? 'Valor (R$)' : 'Salário (R$)';
  $('#v-det-t').textContent = r ? 'O que você precisa?' : d ? 'O que precisa ser feito?' : 'Como é o trabalho?';
  $('#v-det-s').textContent = (r ? 'Escreva em poucas palavras, como "instalar uma tomada". ' : d ? 'Conte o tamanho do serviço, o horário e o que a pessoa precisa levar. ' : 'Conte o que a pessoa vai fazer, se precisa de experiência e os benefícios. ') + 'Não coloque telefone nem endereço completo: todo mundo vê.';
  if (!r) document.querySelectorAll('#f-vaga [name=plano]').forEach(i => { i.nextElementSibling.querySelector('small').textContent = dinheiro(PRECOS[f][parseInt(i.value)][+i.value.endsWith('u')]); });
  mostrarTitulo(); ajustarExemplo();
  const c = $('#v-cobrancas'), antes = marcado('cobranca') || c.dataset.atual, op = d ? { combinar: 'A combinar no chat', dia: 'Por dia', hora: 'Por hora', ...(c.dataset.atual === 'servico' && { servico: 'Pelo serviço todo' }) } : { combinar: 'A combinar', mes: 'Por mês', hora: 'Por hora' };
  const atual = op[antes] ? antes : 'combinar';
  c.querySelector('.fichas').innerHTML = Object.entries(op).map(([k, t]) => opcao('cobranca', k, k === atual, t)).join('');
  ajustarValor();
  dica();
}

// a diária sai do ar quando a data passa: avisa se o prazo escolhido é maior que o necessário
function dica() {
  const d = marcado('forma') === 'diaria', i = $('#v-inicio').value, s = parseInt($('#f-vaga [name=plano]:checked')?.value || 1);
  const basta = i ? Math.max(1, Math.ceil(((new Date(i) - new Date(hoje())) / 864e5 + 1) / 7)) : 9;
  $('#v-dica').textContent = !d || !i ? 'O tempo começa a contar quando o anúncio entra no ar.' : s > basta ? `O anúncio sai do ar depois da data de início. Para esse dia, ${plural(basta, 'semana já basta', 'semanas já bastam')}.` : 'O tempo começa quando o anúncio entra no ar. A diária sai da lista depois da data de início.';
}

const MOTIVOS = { empresa: 'para registrar sua empresa', candidatar: 'para se candidatar', anunciar: 'para anunciar', meus: 'para ver seus anúncios e candidaturas', denunciar: 'para denunciar' };
const motivo = () => MOTIVOS[sessionStorage.getItem('motivo')] || '';
const temSenha = () => !!user?.user_metadata?.tem_senha;
function pedirEntrada(m) { sessionStorage.setItem('volta', location.search); sessionStorage.setItem('motivo', m); return ir(!user ? './?p=entrar' : temSenha() ? './?p=perfil' : './?p=senha', true); }
async function abrir() {
  clearInterval(relogioConversa);
  const n = ++vez, q = new URLSearchParams(location.search), id = q.get('vaga') || q.get('id');
  let p = q.get('vaga') ? 'vaga' : q.get('p') || 'inicio';
  if (!Object.hasOwn(telas, p)) p = 'inicio';
  const fechada = ['avisos', 'empresa', 'perfil', 'anunciar', 'meus', 'senha', 'pronto', 'conversa'].includes(p);
  if (!['entrar', 'perfil', 'senha', 'pronto'].includes(p)) sessionStorage.removeItem('motivo');
  // entrou com o código, mas ainda não criou a senha
  if (fechada && user && !temSenha() && p !== 'senha') { if (p !== 'perfil') sessionStorage.setItem('volta', location.search); return ir('./?p=senha', true); }
  if (fechada && !['perfil', 'senha'].includes(p) && !(user && perfil)) return pedirEntrada(p);
  if (fechada && !user) { sessionStorage.setItem('volta', location.search); return ir('./?p=entrar', true); }
  menu(p === 'inicio' ? '' : p === 'conversa' ? 'meus' : p === 'empresa' ? 'perfil' : p); atualizarNovas();
  let r; try { r = await telas[p](id); } catch (e) { console.warn(e); r = [`<div class="vazio"><p>${esc(traduzir(e))}</p><button data-acao="recarregar">Tentar de novo</button></div>`]; }
  if (n !== vez || !r) return;
  tela.innerHTML = r[0]; scrollTo(0, 0); r[1]?.(); mostrarLogos(); trocarVersao(); perguntarAvisos(p);
}
// versão nova publicada: recarrega sozinho, mas nunca no meio de um cadastro, anúncio ou texto sendo escrito
let versaoVelha = false;
const trocarVersao = () => {
  const p = new URLSearchParams(location.search).get('p') || '';
  if (!versaoVelha || !['', 'inicio', 'ajuda', 'regras', 'privacidade', 'meus', 'marca', 'avisos'].includes(p) || document.querySelector('dialog[open]') || $('#busca')?.value) return;
  versaoVelha = false; location.reload();
};
const voltar = padrao => { const v = sessionStorage.getItem('volta'); sessionStorage.removeItem('volta'); sessionStorage.removeItem('motivo'); return ir('./' + (v ?? padrao)); };
const jaEntrou = () => { try { return !!localStorage.getItem('ja-entrou'); } catch { return false; } };
const carregarPerfil = async () => { perfil = user ? await rpc('meu_perfil') : null; if (perfil) try { localStorage.setItem('ja-entrou', '1'); } catch { } conferirAvisos(); };

// ===== foto do perfil (arquivo fechado: só abre para a própria pessoa e para quem recebeu a candidatura) =====
async function mostrarFotos() {
  await Promise.all([...document.querySelectorAll('img[data-foto]')].map(async i => {
    try { const u = certo(await sb.storage.from('fotos').createSignedUrl(i.dataset.foto + '/foto.jpg', 600)).signedUrl; i.onload = () => { i.hidden = false; }; i.src = u; } catch (e) { console.warn(e); }
  }));
}
// corta no centro, diminui e refaz a imagem: fica leve e sem a localização que o celular grava na foto
async function prepararFoto(arquivo) {
  const u = URL.createObjectURL(arquivo), i = new Image();
  try {
    i.src = u; await i.decode();
    const l = Math.min(i.naturalWidth, i.naturalHeight), t = Math.min(l, 600), c = document.createElement('canvas'); c.width = c.height = t;
    c.getContext('2d').drawImage(i, (i.naturalWidth - l) / 2, (i.naturalHeight - l) / 2, l, l, 0, 0, t, t);
    return await new Promise((ok, ruim) => c.toBlob(b => b ? ok(b) : ruim(Error('foto')), 'image/jpeg', 0.85));
  } catch { return null; } finally { URL.revokeObjectURL(u); }
}

// ===== formulários =====
const envios = {
  'f-busca': async () => { filtrar(); $('#lista').scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  async 'f-login'() {
    emailLogin = $('#e-email').value.trim().toLowerCase();
    $('#e-erro').hidden = true;
    const r = await sb.auth.signInWithPassword({ email: emailLogin, password: $('#e-senha').value });
    if (/invalid login credentials/i.test(r.error?.message)) { $('#e-erro').hidden = false; $('#e-senha').value = ''; $('#e-senha').focus(); return; }
    user = certo(r).user;
    await carregarPerfil(); await (perfil ? voltar('') : ir('./?p=perfil', true));
  },
  async 'f-senha'() {
    const s = $('#n-senha').value, trocou = temSenha();
    if (s !== $('#n-senha2').value) return dizer('As duas senhas estão diferentes. Digite de novo.');
    user = certo(await sb.auth.updateUser({ password: s, data: { tem_senha: true } })).user;
    await (perfil ? voltar(trocou ? '?p=perfil' : '') : ir('./?p=perfil', true)); dizer('Senha salva.');
  },
  async 'f-criar'() { // cadastro sem código: e-mail e senha, e segue direto para as perguntas
    const email = emailLogin = $('#e-email').value.trim().toLowerCase();
    if ($('#n-senha').value !== $('#n-senha2').value) { $('#n-senha2').focus(); return dizer('As duas senhas estão diferentes. Digite de novo.'); }
    const r = await sb.auth.signUp({ email, password: $('#n-senha').value, options: { data: { tem_senha: true, quer: lerQuiz().papel || '' } } }); // quer: escolhe a mensagem de boas-vindas
    if (/already (been )?registered|already exists/i.test(r.error?.message)) { entrada = ''; await ir('./?p=entrar&login=1'); return dizer('Este e-mail já tem cadastro. Entre com a sua senha.'); }
    const d = certo(r); if (!d.session) throw Error('sem sessão');
    user = d.user; entrada = ''; await carregarPerfil();
    // o e-mail de boas-vindas (um para quem quer trabalhar, outro para quem quer contratar) usa o modelo "Reset password" do Supabase, que o app não usa para mais nada
    sb.auth.resetPasswordForEmail(email).then(x => { if (x.error) console.warn(x.error); }, e => console.warn(e));
    await ir('./?p=perfil', true); dizer('Parabéns! Cadastro criado. Agora responda algumas perguntas rápidas.');
  },
  async 'f-email'() { const email = emailLogin = $('#e-email').value.trim().toLowerCase(); certo(await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })); emailCodigo = email; await abrir(); },
  async 'f-codigo'() {
    user = certo(await sb.auth.verifyOtp({ email: emailCodigo, token: $('#e-codigo').value.replace(/\D/g, ''), type: 'email' })).session.user;
    const nova = entrada === 'esqueci' || !temSenha(); emailCodigo = entrada = ''; await carregarPerfil();
    await (nova ? ir('./?p=senha', true) : perfil ? voltar('') : ir('./?p=perfil', true));
  },
  async 'f-quiz'(f) {
    const q = anotarQuiz(), passos = passosQuiz(q), passo = f.dataset.passo;
    if (passo === 'papel' && !q.papel) return dizer('Toque em uma opção para continuar.');
    if (passo === 'nome' && !/\S{2,}\s+\S/.test(q.nome)) return dizer('Escreva seu nome e sobrenome para continuar.');
    if (passo === 'zap' && !/^(55)?[1-9]\d{9,10}$/.test(q.zap.replace(/\D/g, ''))) return dizer('Confira o WhatsApp: escreva o DDD e o número.');
    if (passo === 'cidade' && !q.cidade) return dizer('Digite o nome e toque na sua cidade.');
    if (['sexo', 'como'].includes(passo) && !q[passo]) return dizer('Toque em uma opção para continuar.');
    if (passo === 'voce') { if (!q.sexo) return dizer('Toque em uma opção para continuar.'); const erro = erroNascimento(q.nasc); if (erro) return dizer(erro); }
    if (passo !== 'fim') { q.n = passos.indexOf(passo) + 1; guardarQuiz(q); $("#msg").hidden = true; return abrir(); }
    const trab = q.papel !== 'contratar';
    await rpc('salvar_perfil', { p: { cidade: q.cidade || cidadeAtual().codigo, nome: q.nome, whatsapp: q.zap, papel: q.papel, sobre: trab ? q.sobre || '' : '', sexo: q.sexo || '', nascimento: trab ? lerNascimento(q.nasc || '') : '', avisos: trab ? q.avisos || [] : [], aceito: $('#q-aceito').checked } });
    const pj = q.papel !== 'trabalhar' && q.como === 'pj'; if (pj) sessionStorage.setItem('cadastro-empresa', '1'); else sessionStorage.removeItem('cadastro-empresa');
    sessionStorage.removeItem('quiz'); await carregarPerfil(); await ir(pj ? './?p=empresa' : './?p=pronto', true);
  },
  async 'f-perfil'(f) {
    const papel = f.papel.value, trabalha = papel !== 'contratar';
    const arquivoFoto = trabalha && $('#p-foto').files[0], foto = arquivoFoto && await prepararFoto(arquivoFoto);
    if (arquivoFoto && !foto) return dizer('Não consegui abrir essa foto. Escolha outra imagem.');
    if (trabalha) { const erro = erroNascimento($('#p-nasc').value); if (erro) { $('#p-nasc').focus(); return dizer(erro); } }
    await rpc('salvar_perfil', { p: { nome: $('#p-nome').value, sexo: $('#p-sexo').value, nascimento: trabalha ? lerNascimento($('#p-nasc').value) : '', whatsapp: $('#p-zap').value, papel, sobre: $('#p-sobre').value, como_empresa: $('#p-pj').checked, empresa_nome: $('.p-empresa').value, empresa_sobre: $('#p-emp-sobre').value, aceito: true } });
    if (foto) { certo(await sb.storage.from('fotos').upload(user.id + '/foto.jpg', foto, { upsert: true, contentType: 'image/jpeg' })); await rpc('marcar_foto', { tem: true }); }
    await carregarPerfil(); await ir('./?p=perfil'); dizer('Perfil salvo.');
  },
  async 'f-vaga'(f) {
    const v = i => $('#v-' + i), forma = f.forma.value, d = forma === 'diaria', rapido = forma === 'rapido', plano = marcado('plano') || '1', servico = marcado('servico');
    if (v('detalhes').value.trim().length < MINIMO) { v('detalhes').focus(); return dizer('Escreva o que você precisa. Pode ser curto.'); }
    if (v('ponto-colar').value.trim() && !v('ponto').value) { v('ponto-colar').closest('details').open = true; v('ponto-colar').focus(); return dizer('Confira as coordenadas ou deixe em branco.'); }
    const valor = v('valor').disabled ? '' : lerMoeda(v('valor').value);
    if (valor !== '' && !(valor >= 1 && valor <= 50000)) { v('valor').focus(); return dizer('Confira o valor: ele vai de R$ 1,00 a R$ 50.000,00.'); }
    const [lat = '', lng = ''] = v('ponto').value.split(',');
    await rpc('salvar_vaga', { p: { id: f.dataset.id, lat, lng, forma, titulo: rapido && servico !== 'Outro' ? servico : v('titulo').value, tipo: marcado('tipo'), servico, horario: forma === 'emprego' ? v('horario').value : '', quem: v('quem').value, lugar: v('lugar').value, inicio: d ? v('inicio').value : '', dias: d ? v('dias').value : '', cobranca: marcado('cobranca'), valor, pessoas: v('pessoas').value, almoco: v('almoco').checked, transporte: v('transporte').checked, detalhes: v('detalhes').value, semanas: parseInt(plano), urgente: plano.endsWith('u') } });
    avisarPainel(); await ir('./?p=meus');
    await perguntar('Seu anúncio foi para a análise', 'Ele será liberado dentro de 15 a 30 minutos. ' + (GRATIS ? '' : 'Depois de aceito, falta só o pagamento por Pix para ir ao ar. ') + 'Acompanhe em "Meus".', 'Entendi', null, null);
  },
  async 'f-cnpj'() {
    dizer('Buscando na Receita...');
    const r = certo(await sb.functions.invoke('avisar-vaga', { body: { cnpj: $('#n-cnpj').value } })); if (r.erro) { $('#n-cnpj').focus(); return dizer(r.erro); }
    $('#msg').hidden = true; achada = r.empresa; await abrir();
  },
  async 'f-empresa'(f) {
    const nova = !!achada; await rpc('salvar_empresa', { p: { cnpj: f.dataset.id, nome: $('#n-nome').value, telefone: $('#n-tel').value, email: $('#n-email').value, logo: logoNova } });
    avisarPainel(); achada = null; const cadastro = sessionStorage.getItem('cadastro-empresa'); sessionStorage.removeItem('cadastro-empresa'); await (cadastro ? ir('./?p=pronto', true) : abrir()); dizer(nova ? 'Cadastro enviado! A resposta sai em até 72 horas.' : 'Dados da empresa salvos.');
  },
  async 'f-mensagem'() {
    const c = $('#m-texto'), texto = c.value.trim(); if (!texto) return;
    const id = await rpc('enviar_mensagem', { ...lerConversa(), texto }); c.value = ''; c.style.height = '';
    sb.functions?.invoke('avisar-vaga', { body: { mensagem: id } }).catch(() => { });
    await buscarMensagens(); c.focus({ preventScroll: true });
  },
  async 'f-candidatar'(f) {
    if (!user || !perfil) return pedirEntrada('candidatar');
    const como = f.como?.value || 'pf'; // sem descrição no perfil, a experiência precisa vir no recado
    if ($('#c-msg').value.trim().length < 10 && !(como === 'pj' ? perfil.empresa_sobre : perfil.sobre)) { $('#c-msg').focus(); return dizer('Conte um pouco da sua experiência. Pode ser curto.'); }
    await rpc('candidatar', { qual: f.dataset.id, mensagem: $('#c-msg').value, como }); await abrir(); dizer('Candidatura enviada. Converse com quem anunciou em "Meus".');
  },
};
document.addEventListener('submit', async e => {
  const f = envios[e.target.id]; if (!f) return;
  e.preventDefault(); const b = e.target.querySelector('button:not([type=button])'); if (b.disabled) return; b.disabled = true;
  try { await f(e.target); } catch (x) { console.warn(x); dizer(traduzir(x)); } finally { b.disabled = false; }
});

// ===== botões =====
const acoes = {
  recarregar: () => abrir(),
  area(a) { areaVista = a === areaVista ? '' : a; servicoVisto = ''; apertar('area', areaVista); listarServicos(); filtrar(); if (areaVista) $('#f-servicos').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, // tocar de novo desmarca
  servico(s) { servicoVisto = s; apertar('servico', s); filtrar(); },
  forma(f) { formaVista = f; apertar('forma', f); listarServicos(); filtrar(); },
  'limpar-filtros'() { areaVista = servicoVisto = formaVista = $('#busca').value = ''; apertar('area', null); apertar('forma', ''); listarServicos(); filtrar(); },
  'quiz-voltar': () => { const q = anotarQuiz(); q.n = Math.max(0, (q.n || 0) - 1); guardarQuiz(q); return abrir(); },
  async trabalhos() { // escolhe de quais trabalhos quer notificação
    await carregarAreas();
    $('#trab-lista').innerHTML = areas.map(({ area: t, servicos: s }) => `<label class="escolha"><input type="checkbox" value="${esc(t)}" ${(perfil.avisos || []).includes(t) ? 'checked' : ''}><span class="desenho" aria-hidden="true">${desenho(t)}</span><span><b>${esc(t)}</b><small>${esc(s.slice(0, 3).join(', '))}</small></span></label>`).join('');
    $('#dlg-trabalhos').showModal();
  },
  async 'salvar-trabalhos'() {
    perfil.avisos = await rpc('salvar_avisos', { quais: [...document.querySelectorAll('#trab-lista :checked')].map(x => x.value) });
    $('#dlg-trabalhos').close(); const c = $('#p-trabalhos'); if (c) c.innerHTML = fichasTrab(perfil.avisos);
    dizer(perfil.avisos.length ? 'Pronto! Trabalhos salvos.' : 'Sem nenhum trabalho marcado, você não recebe aviso de anúncio novo.');
  },
  'quiz-todos': () => { document.querySelectorAll('[name=q-avisos]').forEach(x => { x.checked = true; }); ajustarQuiz(); },
  'quiz-frase': (t, b) => { const c = $('#q-sobre'); c.value = (c.value.trim() + (c.value.trim() ? (/[.!?]$/.test(c.value.trim()) ? ' ' : '. ') : '') + t + '.').slice(0, 1500); b.hidden = true; ajustarQuiz(); },
  'baixar-app': () => oferecerApp(),
  'baixar-ja': () => pedidoInstalar ? instalarApp() : oferecerApp(),
  async 'permitir-avisos'() { // permitiu: fecha na hora, e a ligação termina por trás
    const falta = await pedirPermissao(); if (falta) { $('#avi-p').textContent = falta; return; }
    $('#dlg-avisos').close(); tocar(); dizer('Pronto! Notificações permitidas.'); avisosDepois = 0; ligarAvisos();
  },
  'negar-avisos'() { localStorage.setItem('avisos-negou', '1'); $('#dlg-avisos').close(); dizer('Tudo bem. Se mudar de ideia, ative em Perfil.'); },
  async cidade() { await carregarCidades(); $('#cid-campo').innerHTML = campoCidade(); $('#dlg-cidade').showModal(); sugerirCidades($('#cid-campo [data-cidade]')); },
  async 'escolher-cidade'(id, b) {
    const c = cidades.find(x => x.codigo === Number(id)), i = b.closest('.campo-cidade').querySelector('[data-cidade]');
    if (!$('#dlg-cidade').open) { i.value = nomeCidade(c); i.dataset.codigo = c.codigo; sugerirCidades(i); return ajustarQuiz(); }
    if (perfil) { await rpc('trocar_cidade', { qual: c.codigo }); perfil.cidade = c.codigo; }
    try { localStorage.setItem('cidade', c.codigo); } catch { }
    $('#dlg-cidade').close(); await abrir(); dizer(`Cidade: ${nomeCidade(c)}.${perfil && perfil.papel !== 'trabalhar' ? ' Seus próximos anúncios vão para ela.' : ''}`);
  },
  // escolher trabalhar ou contratar: abre os passos em Como funciona
  objetivo(k) {
    history.replaceState(history.state, '', './?p=ajuda&quero=' + k);
    document.querySelectorAll('[data-acao=objetivo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === k));
    document.querySelectorAll('[data-ajuda]').forEach(x => { x.hidden = x.dataset.ajuda !== k; });
    $(`[data-ajuda=${k}]`).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  },
  // o cadastro já começa com a escolha feita, na pergunta seguinte
  cadastrar(k) { guardarQuiz({ ...lerQuiz(), papel: k, n: 1 }); if (user) return ir('./?p=perfil'); emailCodigo = ''; entrada = 'criar'; return ir('./?p=entrar'); },
  async avaliar(id, b) { const n = Number(b.dataset.n), y = scrollY; await rpc('avaliar', { qual: id, com: b.dataset.com, estrelas: n }); await abrir(); scrollTo(0, y); dizer(`Nota enviada: ${plural(n, 'estrela', 'estrelas')}. Obrigado!`); },
  'modo-entrada': m => { emailLogin = $('#e-email').value.trim(); entrada = m; return abrir(); },
  'trocar-senha': () => ir('./?p=senha'),
  'outro-email': () => { emailCodigo = ''; return abrir(); },
  async 'ativar-avisos'() { const falta = await pedirPermissao(); if (falta) return dizer(falta); tocar(); dizer('Pronto! Notificações permitidas.'); avisosDepois = 0; ligarAvisos(); mostrarEstadoAvisos(); mostrarConvite(); },
  async sair() { await desativarAvisos(); await sb.auth.signOut(); user = perfil = null; minhas = new Set(); proprios = new Set(); achada = null; ['volta', 'quiz', 'cadastro-empresa'].forEach(k => sessionStorage.removeItem(k)); await ir('./'); dizer('Você saiu da conta.'); },
  async 'excluir-conta'() {
    if (!await perguntar('Excluir sua conta?', 'Seu perfil, foto, anúncios, candidaturas e conversas serão apagados. Não dá para desfazer.', 'Excluir tudo')) return;
    if (perfil.foto) certo(await sb.storage.from('fotos').remove([user.id + '/foto.jpg']));
    await rpc('excluir_minha_conta'); await acoes.sair(); dizer('Conta excluída.');
  },
  async 'apagar-foto'() { certo(await sb.storage.from('fotos').remove([user.id + '/foto.jpg'])); await rpc('marcar_foto', { tem: false }); await carregarPerfil(); await abrir(); dizer('Foto apagada.'); },
  async encerrar(id) { if (!await perguntar('Encerrar este anúncio?', 'Ele sai do app e não pode ser reaberto. Você continua vendo os candidatos.', 'Encerrar')) return; await rpc('encerrar_vaga', { qual: id }); await abrir(); dizer('Anúncio encerrado.'); },
  async contratar(id, b) {
    const { com, nome } = b.dataset;
    if (!await perguntar('Tem certeza que deseja contratar?', `${nome} recebe o aviso na hora e o WhatsApp fica liberado para vocês dois. O anúncio sai do ar quando todas as vagas dele forem preenchidas.`, 'Sim', null, 'Não')) return;
    const m = await rpc('contratar', { qual: id, com }); sb.functions?.invoke('avisar-vaga', { body: { mensagem: m } }).catch(() => { });
    await abrir(); dizer(`Pronto! Você contratou ${nome}.`);
  },
  'empresa-depois': () => { achada = null; sessionStorage.removeItem('cadastro-empresa'); return ir('./?p=pronto', true); },
  async 'outro-cnpj'() { achada = null; await abrir(); },
  async 'usar-ponto'() {
    if (!navigator.geolocation) return dizer('Este navegador não informa a localização. Use a opção "Não estou no local".');
    dizer('Procurando sua localização...');
    let r; try { r = await new Promise((ok, ruim) => navigator.geolocation.getCurrentPosition(ok, ruim, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 })); }
    catch (e) { return dizer(e.code === 1 ? 'A localização está bloqueada. Libere a localização para o app nas configurações do celular.' : 'Não consegui achar sua localização. Ligue o GPS e tente em um lugar aberto.'); }
    if (!$('#v-ponto')) return; // saiu da tela enquanto o GPS procurava
    const p = { lat: +r.coords.latitude.toFixed(5), lng: +r.coords.longitude.toFixed(5) }, margem = Math.max(5, Math.round(r.coords.accuracy));
    if (!noBrasil(p)) return dizer('O ponto precisa ser no Brasil.');
    $('#v-ponto-colar').value = ''; marcarPonto(p, margem); dizer(margem > 200 ? 'O sinal está fraco e o ponto pode estar errado. Confira no mapa.' : 'Local marcado. Confira no mapa.');
  },
  async 'tirar-ponto'() { $('#v-ponto-colar').value = ''; marcarPonto(null); },
  async plano(k) {
    if (k && GRATIS && !await perguntar(`Contratar o plano ${PLANO.nome}?`, 'É grátis no lançamento e vale por 30 dias. Quando começar a cobrança, você escolhe se quer continuar.', 'Contratar grátis', null)) return;
    await rpc('pedir_plano', { qual: k }); await abrir(); $('#planos')?.scrollIntoView(); if (k) dizer(GRATIS ? 'Plano ativado.' : 'Agora é só pagar o Pix.');
  },
  async 'paguei-plano'() { if (!await perguntar('Você já fez o Pix?', 'A gente confere e ativa o plano.', 'Sim, já paguei', null, 'Ainda não')) return; await rpc('paguei_plano'); avisarPainel(); await abrir(); dizer('Certo! Vamos conferir seu pagamento.'); },
  async 'excluir-empresa'() { if (!await perguntar('Excluir a empresa?', 'Os dados, a logo e o plano mensal são apagados, mesmo se ainda tiver dias pagos. Seus anúncios continuam.', 'Excluir')) return; await rpc('excluir_empresa'); await abrir(); dizer('Empresa excluída.'); },
  async 'copiar-pix'(t) { try { await navigator.clipboard.writeText(t); dizer('Código copiado. Cole no app do seu banco.'); } catch { dizer('Não consegui copiar. Toque em "Ver o código", segure o texto e copie.'); } },
  async 'ja-paguei'(id) { if (!await perguntar('Você já fez o Pix?', 'A gente confere e coloca o anúncio no ar.', 'Sim, já paguei', null, 'Ainda não')) return; await rpc('ja_paguei', { qual: id }); avisarPainel(); await abrir(); dizer('Certo! Vamos conferir seu pagamento.'); },
  async desistir(id) { if (!await perguntar('Retirar candidatura?', 'Quem anunciou deixa de ver seus dados. A conversa também é apagada.', 'Retirar')) return; await rpc('desistir', { qual: id }); minhas.delete(id); await abrir(); dizer('Candidatura retirada.'); },
  async denunciar(id) {
    if (!perfil) return pedirEntrada('denunciar');
    const r = await perguntar('Denunciar anúncio', 'Conte o que está errado. Quem anunciou não fica sabendo quem denunciou.', 'Enviar denúncia', { nome: 'O que aconteceu?', precisa: true });
    if (r) { await rpc('denunciar', { qual: id, texto: r.texto }); dizer('Denúncia enviada. Obrigado por avisar.'); }
  },
  async 'denunciar-conversa'() {
    const r = await perguntar('Denunciar conversa', 'O responsável pelo app vai poder ler esta conversa. A outra pessoa não fica sabendo.', 'Enviar denúncia', { nome: 'O que aconteceu?', precisa: true });
    if (r) { await rpc('denunciar_conversa', { ...lerConversa(), texto: r.texto }); dizer('Denúncia enviada. Obrigado por avisar.'); }
  },
};
document.addEventListener('click', async e => {
  if (e.target.closest('nav a[href*="p=entrar"]')) { sessionStorage.removeItem('motivo'); sessionStorage.removeItem('volta'); }
  if (e.target.closest('a[href*="p=entrar"]')) entrada = '';
  if (e.target.closest('#inst-ok')) return instalarApp();
  const b = e.target.closest('[data-acao]');
  if (b) { if (b.disabled) return; b.disabled = true; try { await acoes[b.dataset.acao](b.dataset.id, b); } catch (x) { console.warn(x); dizer(traduzir(x)); } finally { b.disabled = false; } return; }
  const a = e.target.closest('a[href^="./"]');
  if (a && !a.target && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); ir(a.getAttribute('href')); }
});
document.addEventListener('input', e => { if (e.target.id !== 'v-ponto-colar') return; const p = lerPonto(e.target.value); marcarPonto(noBrasil(p) ? p : null); });
document.addEventListener('change', async e => { // mostra a logo escolhida antes de salvar
  if (e.target.id !== 'n-logo' || !e.target.files[0]) return;
  const d = await prepararLogo(e.target.files[0]), i = $('#n-logo-ver'); if (!d) { e.target.value = ''; return dizer('Não consegui abrir essa imagem. Escolha outra.'); }
  logoNova = i.src = d; i.hidden = false;
});
document.addEventListener('change', async e => { // mostra a foto escolhida antes de salvar
  if (e.target.id !== 'p-foto' || !e.target.files[0]) return;
  const b = await prepararFoto(e.target.files[0]), i = $('#p-foto-ver');
  if (!b) { e.target.value = ''; return dizer('Não consegui abrir essa foto. Escolha outra imagem.'); }
  i.onload = () => { i.hidden = false; }; i.src = URL.createObjectURL(b);
});
document.addEventListener('keydown', e => { if (e.target.id === 'm-texto' && e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover:hover)').matches) { e.preventDefault(); $('#f-mensagem').requestSubmit(); } });
document.addEventListener('input', e => { if (e.target.matches('.moeda')) ajustarMoeda(e.target, e.inputType?.startsWith('delete')); if (e.target.matches('.nasc')) e.target.value = barras(e.target.value); if (e.target.id === 'm-texto') { e.target.style.height = ''; e.target.style.height = Math.min(e.target.scrollHeight + 2, 140) + 'px'; } if (e.target.closest('#f-quiz')) ajustarQuiz(); if (e.target.dataset.mostrar) e.target.dataset.mostrar.split(',').forEach(i => { $('#' + i).type = e.target.checked ? 'text' : 'password'; }); if (e.target.name === 'papel' || e.target.id === 'p-pj') ajustarPerfil(); if (e.target.id === 'busca') filtrar(); if (e.target.name === 'tipo') { $('#v-servicos .fichas').innerHTML = ''; ajustarArea(); sugerirTitulo(); } if (e.target.name === 'servico') sugerirTitulo(); if (e.target.id === 'v-detalhes') contarLetras(); if (e.target.name === 'cobranca') ajustarValor(); if (e.target.name === 'forma') ajustarForma(); if (e.target.name === 'plano' || e.target.id === 'v-inicio') dica(); });
document.addEventListener('input', e => { if (e.target.matches('[data-cidade]')) { e.target.dataset.codigo = ''; ajustarQuiz(); sugerirCidades(e.target); } });
addEventListener('popstate', abrir);

// ===== começo =====
try {
  if (C.url) sb = window.supabase.createClient(C.url, C.chave);
  else if (LOCAL) ({ sb } = await import('../testes/nuvem-falsa.js'));
  if (!sb) tela.innerHTML = '<p class="aviso">App em preparação. Volte em breve.</p>';
  else { user = (await sb.auth.getSession()).data.session?.user || null; await carregarPerfil(); await abrir(); }
} catch (e) { console.warn(e); tela.innerHTML = `<div class="vazio"><p>${esc(traduzir(e))}</p><a class="botao" href="${esc(location.href)}">Tentar de novo</a></div>`; }
contarInstalacao();
if (!LOCAL && 'serviceWorker' in navigator) {
  const sw = navigator.serviceWorker; let jaTinha = !!sw.controller, olhou = Date.now();
  sw.addEventListener('controllerchange', () => { if (jaTinha) { versaoVelha = true; trocarVersao(); } jaTinha = true; });
  sw.register('sw.js').then(r => { // ao voltar para o app (ou a cada 10 minutos), vê se saiu versão nova
    const ver = () => { if (document.hidden || Date.now() - olhou < 60000) return; olhou = Date.now(); r.update().catch(() => { }); };
    document.addEventListener('visibilitychange', ver); addEventListener('focus', ver); setInterval(ver, 600000);
  }).catch(() => { });
}
