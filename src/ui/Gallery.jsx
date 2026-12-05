import { useState } from 'react'
import * as UI from './index.js'

const variants=/** @type {const} */ (['primary','secondary','ghost','link','destructive'])
const tones=/** @type {const} */ (['neutral','accent','info','warning','success','danger'])
function Gallery(){
  const notify=UI.useToast()
  const [dialog,setDialog]=useState('')
  const [selected,choose]=useState(/** @type {string[]} */([]))
  return <UI.AppShell header={<UI.Header brand={<strong>LiftStreak</strong>} links={[{to:'/dev/ui',label:'UI gallery'},{to:'/home',label:'Home'}]}/>}>
    <UI.PageContainer><div className="ui-gallery">
    <UI.PageHeader title="Interface gallery" description="Development preview of shared controls and their interaction states."/>
    <UI.Section><h2>Buttons</h2>{variants.map(variant=><UI.Cluster key={variant}>
      <UI.Button variant={variant}>{variant}</UI.Button><UI.Button variant={variant} data-preview="hover">Hover</UI.Button><UI.Button variant={variant} data-preview="focus">Focus</UI.Button>
      <UI.Button variant={variant} loading>Saving</UI.Button><UI.Button variant={variant} disabled disabledReason="Choose an exercise first.">Continue</UI.Button>
    </UI.Cluster>)}<UI.Cluster><UI.Button iconOnly aria-label="Search"><UI.Icon name="search"/></UI.Button><UI.Button to="/exercises" trailing={<UI.Icon name="arrow"/>}>Browse exercises</UI.Button></UI.Cluster></UI.Section>
    <UI.Section><h2>Fields</h2><UI.FieldRow>
    <UI.Field label="Workout name" hint="Use a name you recognise.">{attrs=><UI.TextInput {...attrs}/>}</UI.Field>
    <UI.Field label="Weight" optional>{attrs=><UI.NumberInput {...attrs} unit="kg"/>}</UI.Field>
    <UI.Field label="Password">{attrs=><UI.PasswordInput {...attrs}/>}</UI.Field>
    <UI.Field label="Session" error="Choose a session.">{attrs=><UI.Select {...attrs}><option value="">Choose a session</option><option>Upper body</option></UI.Select>}</UI.Field>
    <UI.Field label="Notes">{attrs=><UI.Textarea {...attrs}/>}</UI.Field></UI.FieldRow>
    <UI.ChoiceGroup label="Session length"><UI.ChoiceOption variant="card" type="radio" name="length" label="Short" defaultChecked/><UI.ChoiceOption type="radio" name="length" label="Full session"/></UI.ChoiceGroup>
    <UI.SearchableChecklist label="allergies" options={['Peanut','Peanuts','Cashews','Milk','Egg']} aliases={{peanuts:'peanut',cashews:'cashew'}} value={selected} onChange={choose}/></UI.Section>
    <UI.Section><h2>Cards and labels</h2><UI.Grid><UI.Card>Default card</UI.Card><UI.Card variant="raised">Raised card</UI.Card><UI.Card variant="accent">A long exercise name fits within its card at narrow widths.</UI.Card><UI.Card.Link to="/plan">Open plan</UI.Card.Link></UI.Grid>
    <UI.Cluster>{tones.map(tone=><UI.Tag key={tone} tone={tone}>{tone}</UI.Tag>)}</UI.Cluster></UI.Section>
    <UI.Section><h2>Feedback</h2><UI.Cluster><UI.Button onClick={()=>setDialog('details')}>Open dialog</UI.Button><UI.Button onClick={()=>setDialog('confirm')}>Open confirmation</UI.Button>
    <UI.Button onClick={()=>notify({text:'Set saved.'})}>Show success</UI.Button><UI.Button onClick={()=>notify({text:'Could not save.',error:true})}>Show error</UI.Button></UI.Cluster>
    <UI.EmptyState title="No workouts yet" action={<UI.Button to="/workout">Log a workout</UI.Button>}>Your logged workouts appear here.</UI.EmptyState>
    <UI.ErrorState message="Workout could not load." retry={<UI.Button onClick={()=>notify({text:'Retry requested.'})}>Retry</UI.Button>}/>
    <UI.Stack><UI.Skeleton label="Loading text"/><UI.Skeleton shape="card" label="Loading card"/><UI.Skeleton shape="list" label="Loading list"/></UI.Stack></UI.Section>
    <UI.Dialog open={dialog==='details'} title="Workout details" description="Preview a session." onClose={()=>setDialog('')}><UI.Button onClick={()=>setDialog('')}>Close</UI.Button></UI.Dialog>
    <UI.ConfirmDialog open={dialog==='confirm'} title="Reset this workout?" description="This gallery only previews the confirmation." action="Reset workout" onClose={()=>setDialog('')} onConfirm={()=>{setDialog('');notify({text:'Reset confirmed.'})}}/>
    </div></UI.PageContainer></UI.AppShell>
}
export default function GalleryPage(){return <UI.ToastProvider><Gallery/></UI.ToastProvider>}
