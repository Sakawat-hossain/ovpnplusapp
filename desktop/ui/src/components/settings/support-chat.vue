<template>
  <details @toggle="toggle">
    <summary>{{ $t('Chat with support') }}</summary>
    <select :aria-label="$t('Conversation')" :value="ticket" :disabled="busy" @change="select(Number($event.target.value))">
      <option :value="0">{{ $t('New conversation') }}</option>
      <option v-for="row in tickets" :key="row.id" :value="row.id">#{{ row.id }} · {{ $t(row.status) }} · {{ row.subject }}</option>
    </select>
    <button v-if="more" :disabled="reading || busy" class="settingsButton" @click="read(true)">{{ $t('Earlier messages') }}</button>
    <section aria-live="polite">
      <article v-for="msg in messages" :key="msg.id" :class="{mine: !msg.staff}">
        <small>{{ $t(msg.staff ? 'Support' : 'You') }} · {{ msg.created_at }}</small>
        <p dir="auto">{{ msg.body }}</p>
        <button v-if="msg.attached && !msg.image" class="settingsButton" @click="view(msg)">{{ $t('Show screenshot') }}</button>
        <img v-if="msg.image" :src="msg.image" :alt="$t('Attached screenshot')">
      </article>
    </section>
    <p role="alert" v-if="error || readError">{{ $t(error || readError) }}</p>
    <form v-if="!closed" @submit.prevent="send">
      <textarea v-model="body" :disabled="busy" rows="3" required maxlength="3000" dir="auto" :aria-label="$t('Message')" :placeholder="$t('How can we help?')"></textarea>
      <label>{{ $t('Screenshot (optional)') }}<input ref="file" type="file" accept="image/png,image/jpeg,image/webp" :disabled="busy"></label>
      <button class="settingsButton" :disabled="busy || !body.trim()">{{ $t('Send message') }}</button>
    </form>
  </details>
</template>
<script>
export default {
  data() { return { ticket: 0, tickets: [], messages: [], body: '', error: '', busy: false, more: false, timer: null, generation: 0, reading: false, readError: "", retry: null }; },
  computed: { closed() { return this.tickets.find(t => t.id === this.ticket)?.status === 'Closed'; } },
  beforeUnmount() { this.stopReading(); },
  methods: {
    query(action, data) { return window.ipcSender.Desktop(this.$store.state.account.session.AccountID, action, data); },
    stopReading() {
      clearInterval(this.timer);
      this.invalidateRead();
    },
    invalidateRead() {
      ++this.generation;
      if (this.reading) window.ipcSender.CancelSupportRead?.();
      this.reading = false;
    },
    toggle(event) {
      this.stopReading();
      if (event.target.open) {
        this.read();
        this.timer = setInterval(() => this.read(), 7000);
      }
    },
    select(id) {
      this.invalidateRead();
      this.ticket = id;
      this.error = this.readError = '';
      this.more = false;
      this.messages = [];
      this.retry = null;
      this.body = '';
      if (this.$refs.file) this.$refs.file.value = '';
      this.read();
    },
    apply(result, older) {
      this.ticket = result.ticket;
      this.tickets = result.tickets;
      const known = new Map(this.messages.map(m => [m.id, m]));
      // IDs are global. Only page overlap establishes continuity for this ticket.
      // When all 30 messages are new, restart the cursor at this page's oldest ID.
      if (!older && !result.messages.some(m => known.has(m.id))) known.clear();
      if (older || !known.size || !result.more) this.more = result.more;
      for (const m of result.messages) if (!known.has(m.id)) known.set(m.id, m);
      this.messages = [...known.values()].sort((a,b) => a.id - b.id);
      this.readError = '';
    },
    async read(older = false) {
      if (this.busy || this.reading || (older && !this.messages.length)) return;
      this.reading = true;
      const generation = this.generation;
      try {
        const args = this.ticket ? { ticket: this.ticket } : {};
        if (older) args.before = this.messages[0].id;
        const result = await this.query('tickets', args);
        if (this.generation === generation) this.apply(result, older);
      } catch {
        if (this.generation === generation) this.readError = 'Conversation unavailable. Retrying automatically.';
      } finally {
        if (this.generation === generation) this.reading = false;
      }
    },
    async view(msg) {
      const generation = this.generation;
      this.error = '';
      try {
        const { image } = await this.query('image', { id: msg.id });
        if (generation === this.generation) msg.image = 'data:image/jpeg;base64,' + image;
      } catch {
        if (generation === this.generation) this.error = 'Could not open the screenshot.';
      }
    },
    async screenshot(file) {
      if (!file) return null;
      if (file.size > 12 * 1024 * 1024) throw Error('size');
      const image = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
      canvas.width = image.width * scale;
      canvas.height = image.height * scale;
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();
      const encoded = canvas.toDataURL('image/jpeg', 0.76).split(',')[1];
      if (encoded.length > 800000) throw Error('size');
      return encoded;
    },
    async send() {
      if (this.busy || this.closed || !this.body.trim()) return;
      this.busy = true;
      this.invalidateRead();
      const generation = this.generation;
      this.error = '';
      try {
        const image = await this.screenshot(this.$refs.file?.files[0]);
        if (generation !== this.generation) return;
        const ticket = this.ticket || null;
        const body = this.body;
        if (!this.retry || this.retry.ticket !== ticket || this.retry.body !== body || this.retry.image !== image) {
          this.retry = { ticket, body, image, nonce: crypto.randomUUID() };
        }
        const result = await this.query('send', { ...this.retry });
        if (generation !== this.generation) return;
        this.apply(result, false);
        this.body = '';
        if (this.$refs.file) this.$refs.file.value = '';
        this.retry = null;
      } catch (e) { if (generation === this.generation) this.error = e.message === 'size' ? 'Choose a smaller screenshot.' : 'Could not send. Try again.'; }
      finally { this.busy = false; }
    },
  },
};
</script>
<style scoped>
summary { cursor:pointer; color:var(--link-color); padding:10px 0; }
select, textarea { display:block; width:100%; box-sizing:border-box; margin:8px 0; color:inherit; background:var(--surface-color); padding:8px; border:1px solid var(--surface-border); border-radius:8px; }
section { max-height:225px; overflow:auto; }
article { white-space:pre-wrap; overflow-wrap:anywhere; padding:10px; background:var(--surface-color); margin:8px 24px 8px 0; border-radius:10px; }
.mine { margin:8px 0 8px 24px; border:1px solid var(--accent-color); }
small { color:var(--text-muted); }
img,input { display:block; max-width:100%; margin:6px 0; }
</style>
