import { createRouter, createWebHistory } from 'vue-router'
import ShipList from './views/ShipList.vue'
import ControlShell from './views/ControlShell.vue'

export const router = createRouter({
    history: createWebHistory(),
    routes: [
        { path: '/', component: ShipList },
        { path: '/control/:id', component: ControlShell }
    ]
})
