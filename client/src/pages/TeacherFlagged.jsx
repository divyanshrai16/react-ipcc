import React, {useEffect, useState, useRef} from 'react'

export default function TeacherFlagged(){
  const [items, setItems] = useState([])
  const wsRef = useRef(null)

  async function load(){
    try{
      const res = await fetch('/api/v1/teacher/flagged-submissions', {credentials: 'include'})
      if(!res.ok) throw new Error('Failed')
      const j = await res.json()
      setItems(j.flagged || [])
    }catch(e){
      console.error(e)
    }
  }

  useEffect(()=>{
    load()

    // Connect to admin websocket for live alerts
    try{
      const url = (location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/api/v1/admin/ws'
      const ws = new WebSocket(url)
      ws.onopen = ()=> console.log('admin ws open')
      ws.onmessage = (ev)=>{
        try{
          const p = JSON.parse(ev.data)
          if(p.type === 'submission_flagged'){
            // Refresh list or optimistically prepend
            load()
          }
        }catch(e){console.error(e)}
      }
      ws.onerror = (e)=> console.warn('ws error', e)
      wsRef.current = ws
      return ()=>{ if(wsRef.current) wsRef.current.close() }
    }catch(e){ console.warn('ws connect failed', e) }
  },[])

  return (
    <div className="p-6">
      <h2 className="text-2xl font-bold mb-4">Flagged Submissions</h2>
      <div className="overflow-auto border rounded">
        <table className="min-w-full table-auto">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-2">Submitted At</th>
              <th className="px-3 py-2">Student</th>
              <th className="px-3 py-2">Exam</th>
              <th className="px-3 py-2">AI Score</th>
              <th className="px-3 py-2">Violation Score</th>
              <th className="px-3 py-2">Details</th>
            </tr>
          </thead>
          <tbody>
            {items.map(it=> (
              <tr key={it.submission_id} className="border-t">
                <td className="px-3 py-2">{it.submitted_at || '-'}</td>
                <td className="px-3 py-2">{it.student_name} <div className="text-xs text-gray-500">{it.student_email}</div></td>
                <td className="px-3 py-2">{it.exam_title} <div className="text-xs text-gray-500">{it.exam_code}</div></td>
                <td className="px-3 py-2">{it.ai_score !== null ? it.ai_score.toFixed(3) : '-'}</td>
                <td className="px-3 py-2">{it.violation_score !== null ? it.violation_score.toFixed(3) : '-'}</td>
                <td className="px-3 py-2"><pre className="text-xs max-w-xl overflow-auto">{JSON.stringify(it.ai_details,null,2)}</pre></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
