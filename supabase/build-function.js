/* Gera supabase/functions/pvp-move/index.ts: um arquivo único com as regras do jogo
   (js/data.js + js/cards-core.js + js/engine.js), o robô dos bots (decisões de js/battle.js e js/battle-tac.js, supabase/bot-ai.js) e a conferência das jogadas (supabase/function-handler.js).
   Rode com:  node supabase/build-function.js
   Depois publique a função no Supabase (Edge Functions → pvp-move → colar o index.ts → Deploy).
   IMPORTANTE: sempre que mudar regras, cartas de teste ou o motor, gere e publique de novo,
   senão o servidor recusa jogadas que o jogo acha válidas. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const parts = ['js/data.js', 'js/cards-core.js', 'js/engine.js'];
// o robô do jogo (só as decisões, sem tela), para o servidor jogar pelos bots da Fila (supabase/bot-ai.js)
const part = (t, x, y) => { const a = t.indexOf(x), b = t.indexOf(y); if (a < 0 || b < 0) throw new Error('não achei o trecho do robô: ' + x); return t.slice(a, b); };
const robot = 'const C = x => E.card(x);\n' + part(read('js/battle.js'), 'function aiSlotFor', '// a IA joga pelo lado')
  + '\n' + part(read('js/battle-tac.js'), '/* ---------------- robô do Tático: decisões', '// fim das decisões do robô');
const stamp = parts.map(read).join('').length;
const out = `// @ts-nocheck
// GERADO por supabase/build-function.js a partir de ${parts.join(', ')} e supabase/function-handler.js.
// Não edite à mão: mude os arquivos do jogo e gere de novo. (tamanho das regras: ${stamp})
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

${parts.map(f => `// ===== ${f} =====\n${read(f)}`).join('\n\n')}

// ===== robô: js/battle.js e js/battle-tac.js (decisões) =====
${robot}

// ===== supabase/bot-ai.js =====
${read('supabase/bot-ai.js')}

// ===== supabase/function-handler.js =====
${read('supabase/function-handler.js')}
`;
const dir = path.join(__dirname, 'functions', 'pvp-move');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'index.ts'), out);
console.log('supabase/functions/pvp-move/index.ts gerado (' + Math.round(out.length / 1024) + ' KB)');
