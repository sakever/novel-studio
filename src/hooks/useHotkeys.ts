import {useEffect, useRef} from 'react'

type Hotkey = {
    /** 如 'mod+s'、'mod+enter'、'escape'（mod = Ctrl/Cmd） */
    combo: string
    handler: (e: KeyboardEvent) => void
    /** 返回 false 时本次不触发（例如焦点在输入框内） */
    enabled?: () => boolean
}

const matches = (e: KeyboardEvent, combo: string) => {
    const parts = combo.toLowerCase().split('+')
    const key = parts[parts.length - 1]
    const wantMod = parts.includes('mod')
    const wantShift = parts.includes('shift')
    const modOk = wantMod === (e.ctrlKey || e.metaKey)
    const shiftOk = wantShift === e.shiftKey
    const keyOk = e.key.toLowerCase() === key
    return modOk && shiftOk && keyOk
}

/** 全局键盘快捷键。handler 内自行做条件判断，避免依赖闭包过期值时传 ref。 */
export function useHotkeys(hotkeys: Hotkey[]) {
    const ref = useRef(hotkeys)
    ref.current = hotkeys
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            for (const hk of ref.current) {
                if (matches(e, hk.combo) && (hk.enabled?.() ?? true)) {
                    e.preventDefault()
                    hk.handler(e)
                    return
                }
            }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [])
}
