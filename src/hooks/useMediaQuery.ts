import {useEffect, useState} from 'react'

/** 订阅 CSS 媒体查询；首次渲染返回 false，挂载后同步真实值 */
export function useMediaQuery(query: string) {
    const [matches, setMatches] = useState(false)
    useEffect(() => {
        const mql = window.matchMedia(query)
        const update = () => setMatches(mql.matches)
        update()
        mql.addEventListener('change', update)
        return () => mql.removeEventListener('change', update)
    }, [query])
    return matches
}
