import { createApp } from "vue";
import { createPinia } from "pinia";
import Antd from "ant-design-vue";
import App from "./App.vue";
import { router } from "./router/index.js";
import "ant-design-vue/dist/reset.css";
import "./styles/main.scss";

createApp(App).use(createPinia()).use(router).use(Antd).mount("#app");
