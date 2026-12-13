//
//  UI for IVPN Client Desktop
//  https://github.com/ivpn/desktop-app
//
//  Created by Stelnykovych Alexandr.
//  Copyright (c) 2023 IVPN Limited.
//
//  This file is part of the UI for IVPN Client Desktop.
//
//  The UI for IVPN Client Desktop is free software: you can redistribute it and/or
//  modify it under the terms of the GNU General Public License as published by the Free
//  Software Foundation, either version 3 of the License, or (at your option) any later version.
//
//  The UI for IVPN Client Desktop is distributed in the hope that it will be useful,
//  but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY
//  or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public License for more
//  details.
//
//  You should have received a copy of the GNU General Public License
//  along with the UI for IVPN Client Desktop. If not, see <https://www.gnu.org/licenses/>.
//

import { createApp } from "vue";

import App from "./App.vue";
import router from "./router";
import store from "./store";

const sender = window.ipcSender;

import "@/main_style.js";
import "@/components/scss/scrollbars.css";

import { translate, resolveLanguage } from './helpers/language';
const systemLanguage = sender.GetSystemLanguage();
store.watch(state => state.settings.displayLanguage, value => {
  document.documentElement.lang = resolveLanguage(value, systemLanguage);
  // Keep map coordinates and window controls in their original orientation.
  document.documentElement.classList.toggle('arabic', document.documentElement.lang === 'ar');
}, {immediate:true});
const app = createApp(App);
app.config.globalProperties.$t = key => translate(store, key, systemLanguage);
app.use(store);
app.use(router);
app.mount("#app");

// Waiting for "change view" requests from main thread
const ipcRenderer = sender.GetSafeIpcRenderer();
ipcRenderer.on("main-change-view-request", (event, arg) => {
  // The selected sidebar tab may differ from the original route parameter.
  if (arg?.name === "settings" && router.currentRoute.value.name === "settings") {
    window.dispatchEvent(new CustomEvent("settings-select", { detail: arg.params.view }));
    return;
  }
  router.push(arg);
});

// After initialized, ask main thread about initial route
setTimeout(async () => {
  let initRouteArgs = await sender.GetInitRouteArgs();
  if (initRouteArgs != null) router.push(initRouteArgs);
}, 0);
