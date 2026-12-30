import { CHAT_API } from '../config.js';

const CHAT_HISTORY = 8; // earlier messages sent as context; the Worker accepts 9 in total

const body  = document.getElementById('t-body');
const log   = document.getElementById('t-log');
const form  = document.getElementById('t-form');
const input = document.getElementById('t-input');
const { whoami, sections: names } = document.querySelector('.terminal').dataset;
const sections = names.split(' ');
let history = [];
let busy = false;

const scrollDown = () => { body.scrollTop = body.scrollHeight; };

// textContent only: neither visitor input nor AI output is ever parsed as HTML
function print(text, className = '') {
  const line = document.createElement('div');
  line.className = `t-out t-reply ${className}`;
  line.textContent = text;
  log.append(line);
  scrollDown();
  return line;
}

function echo(text) {
  const line = document.createElement('div');
  const prompt = document.createElement('span');
  prompt.className = 't-prompt';
  prompt.textContent = 'visitor@sec-portfolio:~$';
  const cmd = document.createElement('span');
  cmd.className = 't-cmd';
  cmd.textContent = text;
  line.append(prompt, ' ', cmd);
  log.append(line);
  scrollDown();
}

const commands = {
  help: () => print([
    'whoami          who is Liam',
    'ls              list sections',
    'cd <section>    open a section',
    `clear           clear the screen${CHAT_API ? ' and start a new chat' : ''}`,
    ...(CHAT_API ? [
      '',
      'Anything else goes to an AI that answers from this site\'s content.',
      'Questions are sent to Anthropic, so leave out anything private.',
    ] : []),
  ].join('\n')),
  whoami: () => print(whoami),
  ls: () => print(sections.map(s => `${s}/`).join('  ')),
  clear: () => { log.replaceChildren(); history = []; },
};

function runCommand(text) {
  const cd = text.match(/^cd\s+(?:~\/|\.\/)?([\w-]+)\/?$/i);
  if (cd) {
    const section = cd[1].toLowerCase();
    if (sections.includes(section)) location.href = `/${section}/`;
    else print(`cd: no such section: ${cd[1]}`, 't-error');
    return true;
  }
  const name = text.toLowerCase();
  if (!Object.hasOwn(commands, name)) return false;
  commands[name]();
  return true;
}

async function ask(question) {
  if (!CHAT_API) {
    print(`command not found: ${question}. Type 'help' for commands.`, 't-error');
    return;
  }

  const messages = [...history, { role: 'user', content: question }];
  const line = print('');
  const cursor = document.createElement('span');
  cursor.className = 't-cursor';
  cursor.textContent = '█';
  const answer = document.createTextNode('');
  line.append(answer, cursor);
  scrollDown();

  try {
    const res = await fetch(CHAT_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages }),
    });
    if (!res.ok) {
      const { error } = await res.json().catch(() => ({}));
      line.remove();
      print(error || 'Something went wrong. Try again.', 't-error');
      return;
    }

    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      answer.data += value;
      scrollDown();
    }
    if (!answer.data.trim()) throw new Error('Empty reply');
    history = [...messages, { role: 'assistant', content: answer.data }].slice(-CHAT_HISTORY);
  } catch (err) {
    console.error('Chat request failed:', err);
    if (!answer.data) line.remove();
    print('Connection lost. Try again.', 't-error');
  } finally {
    cursor.remove();
  }
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text || busy) return;
  input.value = '';
  input.placeholder = '';
  echo(text);
  if (runCommand(text)) return;
  busy = true;
  await ask(text);
  busy = false;
});

document.querySelectorAll('.terminal-try button').forEach(button => {
  button.addEventListener('click', () => {
    if (busy) return;
    input.value = button.textContent;
    form.requestSubmit();
  });
});

// Clicking anywhere in the terminal focuses the prompt, unless selecting text
body.addEventListener('click', () => {
  if (!getSelection().toString()) input.focus({ preventScroll: true });
});
