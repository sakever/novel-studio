import {Fragment} from 'react'
import {parseMarkdownSections, type MarkdownBlock} from '@/lib/markdown'

function Inline({text}: { text: string }) {
    return <>{text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
        part.length > 4 && part.startsWith('**') && part.endsWith('**')
            ? <strong key={i}>{part.slice(2, -2)}</strong>
            : <Fragment key={i}>{part}</Fragment>
    )}</>
}

function Block({block}: { block: MarkdownBlock }) {
    if (block.type === 'p') return <p><Inline text={block.text}/></p>
    const Tag = block.type
    return <Tag>{block.items.map((item, i) => <li key={i}><Inline text={item}/></li>)}</Tag>
}

export default function MarkdownContent({content, skipFirstH1}: {
    content: string;
    skipFirstH1?: string
}) {
    const sections = parseMarkdownSections(content, {skipFirstH1})
    return <>{sections.map((section, i) => (
        <section key={i} className="doc-section">
            {section.title && <h3>{section.title}</h3>}
            {section.blocks.map((block, j) => <Block key={j} block={block}/>)}
        </section>
    ))}</>
}
