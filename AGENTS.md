# afinador

Afinador cromático com transposição, em PWA, voltado a instrumentos de orquestra (sax, clarinete, violino...).
Uso pessoal e portfólio. Vite + Preact + TypeScript, hospedado na Vercel (plano Hobby) com deploy a cada push na `main`.

## Comandos

```
npm run dev      # servidor de desenvolvimento (microfone exige localhost ou HTTPS)
npm test         # Vitest: lógica musical + detecção com sinais sintéticos
npm run build    # tsc + build de produção com service worker
npm run icons    # regera os PNGs do PWA a partir de public/icon.svg
```

## Layout

```
src/music.ts        frequência <-> nota, cents, zonas, nomes (puro)
src/instruments.ts  catálogo: as 12 transposições, ajuste de oitava e cordas (puro)
src/pitch.ts        Detector (pitchy/McLeod + porta de ruído) e Smoother (puro)
src/audio.ts        microfone, gerador de nota e Wake Lock (navegador)
src/settings.ts     configurações em localStorage
src/App.tsx         telas: afinador, gerador, ajustes
src/Gauge.tsx       ponteiro SVG
src/style.css       tokens e estilo (família Dojo em preto e branco)
```

## Decisões

1. **Cromático + transposição, não "escolha as cordas"**. Sopros transpositores precisam ver a nota na escrita deles. O usuário escolhe a **transposição** (Em Dó, Si♭, Lá, Sol... as 12), não o instrumento por nome: uma lista de instrumentos sempre deixa alguém de fora (trompete em Sol, clarinete em Lá). Cada transposição mostra exemplos de instrumentos embaixo. `transpose` = semitons que a escrita fica acima do som real, de 0 a 11 (som sempre abaixo); o **ajuste de oitava do som** (8ª abaixo / Normal / 8ª acima) completa o resto: sax tenor é Si♭ 8ª abaixo (14), trompete em Sol é Sol 8ª acima (-7). No afinador a oitava não muda nada (só o nome da nota aparece); ela vale para o som do Gerador. Um grupo **Cordas** à parte (violino, viola, violoncelo, contrabaixo) mostra as cordas soltas, destacando a mais próxima (até 2 semitons), e não usa o ajuste de oitava. Configurações da lista antiga por nome migram para a transposição equivalente.
2. **Lá de referência ajustável** de 430 a 450 Hz (padrão 440). Orquestras usam 442/443.
3. **Gerador de nota** de qualquer nota e oitava, na escrita do instrumento. É exclusivo com o microfone: trocar de aba desliga o outro, para o app não se ouvir.
4. **Detecção**: `pitchy` (MPM), janela de 4096 amostras (cobre o Mi1 de 41 Hz), porta de RMS 0,006, clareza mínima 0,88 e processamento de áudio do navegador desligado. A suavização usa mediana de 5 + média exponencial, em semitons.
5. **Afinado = ±5 cents fixo**. Até ±15 é amarelo, acima disso vermelho. O número mostrado e a zona usam o mesmo valor arredondado.
6. **Visual da família Dojo (ver `briel0/portfolio`) em preto e branco**: Big Shoulders Display + Martian Mono, cantos retos, corte diagonal, sem sombras. A única cor é a indicativa (verde/amarelo/vermelho, nos mesmos tons da família). As fontes ficam hospedadas no próprio app (`@fontsource`) para funcionar offline.
7. **Nomenclatura** Dó Ré Mi (padrão) ou C D E. Acidentes fixos: Dó♯, Mi♭, Fá♯, Lá♭, Si♭.
8. **PWA**: funciona offline (precache do workbox), é instalável e mantém a tela ligada enquanto escuta ou toca.
10. **Sem botão Iniciar**: o microfone liga sozinho ao abrir a aba Afinador e desliga ao sair do app (`visibilitychange`) ou ao ir para o Gerador. O Chrome deixa o áudio suspenso sem um gesto do usuário; nesse caso o status mostra "Toque na tela para começar" e qualquer toque libera. Se a permissão for negada, aparece o erro com "Tentar de novo".
11. **Tudo numa tela, sem rolagem**: transposição, oitava do som, Lá de referência e nomenclatura ficam numa janela (`<dialog>`) aberta pelo botão do topo. Como a transposição muda a nota mostrada, o botão sempre exibe a transposição e o Lá ("EM SI♭ · 440"), numa linha só, na fonte, altura e linha de base das abas; só o nome é truncado. O topo não repete o nome do app (já está no ícone e no título), para não ter "Afinador" duas vezes ao lado da aba: são só as abas e esse botão. O ponteiro e a nota escalam com a altura da tela (`dvh`).
9. **Testes** só na lógica pura e na detecção (senoides, timbres de clarinete, corda e sax grave, com ruído). A interface é verificada no navegador.
