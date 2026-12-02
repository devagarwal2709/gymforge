import { useId, useState } from 'react'

export function ChoiceList({label,options,value,onChange,help,searchable=false}) {
  const [query,setQuery]=useState('')
  const helpId = useId()
  const selected=(value || '').split(',').map(s=>s.trim()).filter(Boolean)
  const choices=[...new Set([...selected,...options.filter(item=>item.toLowerCase().includes(query.trim().toLowerCase()))])]
  return <fieldset className="card profile-picker" aria-describedby={help ? helpId : undefined}><legend>{label}</legend>
    {help && <p className="muted profile-picker-help" id={helpId}>{help}</p>}
    {searchable && <label>Search allergies<input type="search" className="search-input" value={query} onChange={e=>setQuery(e.target.value)}/></label>}
    <div className="profile-options">{choices.map(item=><label key={item}><input type="checkbox" checked={selected.includes(item)}
      onChange={e=>onChange((e.target.checked ? [...selected,item] : selected.filter(v=>v!==item)).join(', '))}/>{item}</label>)}</div>
    {searchable && query.trim() && !choices.some(item=>item.toLowerCase()===query.trim().toLowerCase()) &&
      <button type="button" className="btn-ghost" disabled={(value?.length || 0)+query.length+2>500 || query.includes(',')} onClick={()=>{
        onChange([...selected,query.trim()].join(', '));setQuery('')
      }}>Add “{query.trim()}”</button>}
  </fieldset>
}

export function HeightField({value,onChange,required}) {
  const [unit,setUnit]=useState('cm')
  const [feet,setFeet]=useState('')
  const [inches,setInches]=useState('')
  function switchUnit(next) {
    if(next==='ft'){
      const total=value ? Math.round(Number(value)/2.54*100)/100 : null
      setFeet(total===null?'':String(Math.floor(total/12)))
      setInches(total===null?'':String(Number((total%12).toFixed(2))))
    }
    setUnit(next)
  }
  function update(ft,inch){
    setFeet(ft);setInches(inch)
    onChange(ft===''?'':Number(((Number(ft)*12+Number(inch))*2.54).toFixed(3)))
  }
  return <fieldset className="card"><legend>Height</legend>
    <label>Height unit<select value={unit} onChange={e=>switchUnit(e.target.value)}><option value="cm">Centimetres</option><option value="ft">Feet and inches</option></select></label>
    {unit==='cm'?<label>Centimetres<input type="number" required={required} min="80" max="250" step="any" value={value} onChange={e=>onChange(e.target.value)}/></label>:
      <div className="profile-fields"><label>Feet<input type="number" required={required} min="2" max="8" value={feet} onChange={e=>update(e.target.value,inches)}/></label>
      <label>Inches<input type="number" min="0" max="11.99" step="0.01" value={inches} onChange={e=>update(feet,e.target.value)}/></label></div>}
  </fieldset>
}
