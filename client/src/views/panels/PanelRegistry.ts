import type { Component } from 'vue'
import type { ClientFunction } from '../../stores/app'

import MotorTailThruster from './MotorTailThruster.vue'
import Gnss from './Gnss.vue'
import MotorGnssDataExport from './MotorGnssDataExport.vue'
import MechanicalArm from './MechanicalArm.vue'
import CameraUsv from './CameraUsv.vue'
import CameraRovOriginal from './CameraRovOriginal.vue'
import GenericJson from './GenericJson.vue'
import Light from './Light.vue'

export interface PanelRegistryEntry {
    functionName: string
    title: string
    icon: string
    description: string
    component: Component
}

const REGISTRY: PanelRegistryEntry[] = [
    {
        functionName: 'motor-only-tail-thruster',
        title: '尾部推进器电机',
        icon: 'M',
        description: '左右两个尾部推进器控制',
        component: MotorTailThruster
    },
    {
        functionName: 'gnss',
        title: 'GNSS 定位',
        icon: 'G',
        description: 'GNSS $GPGGA 解析与地图位置',
        component: Gnss
    },
    {
        functionName: 'motor-gnss-data-export',
        title: '电机数据导出',
        icon: 'E',
        description: '导出电机历史趋势为 CSV',
        component: MotorGnssDataExport
    },
    {
        functionName: 'camera-usv',
        title: 'USV 摄像机',
        icon: 'C',
        description: 'USV 侧 HIKVISION 摄像机视频推流',
        component: CameraUsv
    },
    {
        functionName: 'mechanical-arm',
        title: 'ROV 机械手',
        icon: 'A',
        description: 'ROV 机械手控制',
        component: MechanicalArm
    },
    {
        functionName: 'light',
        title: 'ROV 灯光',
        icon: 'L',
        description: 'ROV 灯光',
        component: Light
    },
    {
        functionName: 'camera-rov-original',
        title: 'ROV 原始视频',
        icon: 'C',
        description: 'ROV 原始视频流',
        component: CameraRovOriginal
    },
    {
        functionName: 'camera-rov-recog',
        title: 'ROV 目标识别视频',
        icon: 'C',
        description: 'ROV 目标识别视频流',
        component: CameraRovOriginal
    }
]

const REGISTRY_BY_NAME = new Map<string, PanelRegistryEntry>(
    REGISTRY.map((e) => [e.functionName, e])
)

export const REGISTERED_FUNCTION_NAMES: string[] = REGISTRY.map((e) => e.functionName)

export function resolvePanel(functionName: string): PanelRegistryEntry {
    return (
        REGISTRY_BY_NAME.get(functionName) ?? {
            functionName,
            title: functionName,
            icon: '?',
            description: '未识别的功能组',
            component: GenericJson
        }
    )
}

// 将某艘船声明的 functions 列表转换为侧栏可显示的项；
export interface SideBarItem {
    fn: ClientFunction
    panel: PanelRegistryEntry
}

export function buildSideBarItems(functions: ClientFunction[]): SideBarItem[] {
    return (functions ?? []).map((fn) => ({
        fn,
        panel: resolvePanel(fn.function_name)
    }))
}
