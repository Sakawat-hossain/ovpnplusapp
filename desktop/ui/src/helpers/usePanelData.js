import { onBeforeUnmount, onMounted, ref, shallowRef } from "vue";

export function usePanelData(read) {
  const data = shallowRef(null);
  const error = ref(false);
  let active = false;
  let pending = false;
  let timer;

  async function refresh() {
    if (!active || pending) return;
    pending = true;
    clearTimeout(timer);
    try {
      if (data.value === null) data.value = await read(true);
      const latest = await read(false);
      if (active) {
        data.value = latest;
        error.value = false;
      }
    } catch {
      error.value = true;
    } finally {
      pending = false;
      if (active) timer = setTimeout(refresh, error.value ? 15000 : 300000);
    }
  }

  onMounted(() => {
    active = true;
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
  });
  onBeforeUnmount(() => {
    active = false;
    clearTimeout(timer);
    window.removeEventListener("online", refresh);
    window.removeEventListener("focus", refresh);
  });
  return { data, error, refresh };
}
