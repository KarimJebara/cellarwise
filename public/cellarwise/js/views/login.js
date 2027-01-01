import { login } from '../api.js';
import { h, icon, clear } from '../ui.js';

const isPlainHttp = () => !window.isSecureContext && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

/** Full-screen sign-in. Uses Grocy's own accounts, so nothing new to manage. */
export function renderLogin(root, { onSignedIn }) {
  let error = '';
  let busy = false;
  let username = '';
  let keep = false;

  const draw = () => {
    clear(root).append(
      h(
        'main',
        { class: 'login' },
        h(
          'form',
          {
            class: 'login__card',
            onSubmit: async (event) => {
              event.preventDefault();
              if (busy) return;
              const form = new FormData(event.currentTarget);
              username = String(form.get('username')).trim();
              keep = form.get('keep') === 'on';
              busy = true;
              error = '';
              draw();
              try {
                await login(username, String(form.get('password')), keep);
                onSignedIn();
              } catch (err) {
                busy = false;
                error = err.message;
                draw();
              }
            },
          },
          h('div', { class: 'login__mark' }, icon('logo', 30)),
          h('h1', { class: 'login__title' }, 'Cellarwise'),
          h('p', { class: 'login__text' }, 'Sign in to see what is in your fridge, freezer and cellar.'),
          isPlainHttp() ? h('p', { class: 'form-error', role: 'note' }, 'This address isn’t encrypted, so your password can be read on the network. Use it only at home, or ask whoever set this up for a secure (https) address.') : null,
          error ? h('p', { class: 'form-error', role: 'alert' }, error) : null,
          field('Username', 'username', 'text', 'username', username),
          field('Password', 'password', 'password', 'current-password'),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'keep', checked: keep }), h('span', null, 'Keep me signed in on this device')),
          h('button', { class: 'btn btn--primary btn--block', type: 'submit', disabled: busy }, busy ? 'Signing in…' : 'Sign in'),
        ),
      ),
    );
    root.querySelector(username && error ? 'input[name=password]' : 'input')?.focus();
  };

  draw();
}

function field(label, name, type, autocomplete, value = '') {
  return h('label', { class: 'field' }, h('span', { class: 'field__label' }, label), h('input', { class: 'input', name, type, autocomplete, value, required: true }));
}
