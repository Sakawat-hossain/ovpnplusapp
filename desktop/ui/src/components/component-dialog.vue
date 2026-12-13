<template>
  <!--
  <div
    style="position: absolute; left: 0px; top: 0px; width: 100%; height: 100%"
  >
  -->
  <dialog
    class="dialogDefaults selectable"
    v-bind:class="{ center: center == true }"
    ref="dlgEl"
    :aria-label="header"
    @click.self="onBackdrop"
    @cancel="onCancel"
  >
    <!-- Header -->
    <div v-if="this.header && this.header.length > 0">
      <div
        style="
          margin-bottom: 10px;
          font-weight: 500;
          font-size: 16px;
          letter-spacing: 0.5px;
        "
      >
        {{ header }}
      </div>
      <div class="horizontalLine" />
    </div>
    <div class="selectable" tabindex="0">
      <slot class="selectable">
        <!-- here will be shown content of component -->
      </slot>
    </div>
    <!-- Footer -->
    <div>
      <form method="dialog" v-if="noCloseButtons !== true">
        <div class="flexRow" style="margin-top: 10px">
          <div style="flex-grow: 1"></div>
          <div class="flexRow">
            <button
              class="master"
              style="height: 28px; min-width: 100px; margin-left: 12px"
            >
              {{ $t('Close') }}
            </button>
          </div>
        </div>
      </form>
    </div>
  </dialog>
  <!--
  </div>
  -->
</template>

<script>
export default {
  props: {
    header: String,
    center: Boolean,
    noCloseButtons: Boolean, // do not show close buttons and do not close when click outside (or escape)
  },
  methods: {
    onCancel(event) {
      if (this.noCloseButtons) event.preventDefault();
    },
    onBackdrop(event) {
      const box = event.currentTarget.getBoundingClientRect();
      if (!this.noCloseButtons && (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom)) this.close();
    },
    showModal() {
      try {
        this.$refs.dlgEl.showModal();
      } catch (e) {
        console.error(e);
      }
    },
    close() {
      try {
        this.$refs.dlgEl.close();
      } catch (e) {
        console.error(e);
      }
    },
  },
};
</script>

<!-- Add "scoped" attribute to limit CSS to this component only -->
<style scoped lang="scss">
@import "@/components/scss/constants";
dialog.dialogDefaults {
  color: var(--text-color);
  background: var(--background-color);
  border: 1px solid rgba(128, 128, 128, 0.5);
  border-radius: 12px;

  max-height: 85%;
  max-width: 85%;
  overflow-y: auto;
}

.center {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
}
</style>
