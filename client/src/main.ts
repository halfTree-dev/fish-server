import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import { createPinia } from 'pinia'
import { router } from './router'
import { initSocket } from './service/socket'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

initSocket()

app.mount('#app')
