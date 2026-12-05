import { ArrowRight, ExternalLink, Search, ChevronDown, Check, Eye, EyeOff, LoaderCircle, CircleAlert } from 'lucide-react'

const glyphs = { arrow: ArrowRight, external: ExternalLink, search: Search, chevron: ChevronDown, check: Check, show: Eye, hide: EyeOff, loading: LoaderCircle, error: CircleAlert }
/** Decorative icon; its enclosing control provides its accessible name.
 * @param {{name:keyof typeof glyphs,size?:number,className?:string}} props */
export function Icon({name,size=18,className}){
  const Glyph=glyphs[name]
  return <Glyph size={size} className={className} aria-hidden="true"/>
}
