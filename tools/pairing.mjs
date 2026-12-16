// Offline QR for the game URL only. Version 2, level L, byte mode, mask 0.
// 34 source bytes, one block of 10 Reed-Solomon check bytes, seven spare bits.
import { isIPv4 } from 'node:net'

function multiply(a,b){
  let value=0
  while(b){
    if(b&1)value^=a
    b>>=1
    a=(a<<1)^((a&128)?0x11d:0)
  }
  return value
}

function packet(url){
  const bytes=Buffer.from(url,'ascii')
  // Mode + 8-bit count + bytes + 4-bit terminator are exactly byte-aligned.
  const data=[0x40|(bytes.length>>4)]
  let tail=bytes.length<<4 & 255
  for(const c of bytes){
    data.push(tail|(c>>4))
    tail=c<<4 & 255
  }
  data.push(tail)
  for(let i=0;data.length<34;i++)data.push(i%2 ? 17 : 236)
  let polynomial=[1],root=1
  for(let k=0;k<10;k++){
    const next=[...polynomial,0]
    polynomial.forEach((term,i)=>next[i+1]^=multiply(term,root))
    polynomial=next
    root=multiply(root,2)
  }
  const work=data.concat(Array(10).fill(0))
  for(let i=0;i<34;i++){
    const lead=work[i]
    for(let j=0;j<11;j++)work[i+j]^=multiply(lead,polynomial[j])
  }
  return data.concat(work.slice(34))
}

export function invitation(url){
  const match=/^http:\/\/([\d.]+):(\d{1,5})\/$/.exec(url)
  if(!match || !isIPv4(match[1]) || +match[2]<1 || +match[2]>65535 || url.length>32)
    throw new Error('Invalid connection address')
  const n=25
  const cells=Array.from({length:n},()=>Array(n).fill(null))
  function square(cx,cy,r){
    for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
      const x=cx+dx,y=cy+dy
      if(x<0 || y<0 || x>=n || y>=n)continue
      const d=Math.max(Math.abs(dx),Math.abs(dy))
      cells[y][x]=r===4 ? d===3 || d<2 : d!==1
    }
  }
  square(3,3,4)
  square(21,3,4)
  square(3,21,4)
  square(18,18,2)
  for(let i=8;i<17;i++)cells[6][i]=cells[i][6]=!(i&1)
  for(let i=0;i<15;i++){
    const bit=!!(0x77c4&(1<<i))
    if(i<8)cells[i>=6?i+1:i][8]=cells[8][24-i]=bit
    else cells[8][i===8?7:14-i]=cells[10+i][8]=bit
  }
  cells[17][8]=true
  const code=packet(url)
  let position=0,up=true
  for(let col=n-1;col>0;col-=2,up=!up){
    if(col===6)col--
    for(let row=0;row<n;row++){
      const y=up?n-1-row:row
      for(const x of [col,col-1]){
        if(cells[y][x]!==null)continue
        const ink=(code[position>>3]>>(7-position%8))&1
        cells[y][x]=Boolean(ink ^ (1-((x+y)&1)))
        position++
      }
    }
  }
  if(position!==359)throw new Error('Invalid module count')
  return cells
}

export function connectionPage(url){
  let path=''
  invitation(url).forEach((row,y)=>row.forEach((dark,x)=>{
    if(dark)path+='M'+x+' '+y+'h1v1h-1Z'
  }))
  return Buffer.from('<!doctype html><html lang="ko"><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width, initial-scale=1"><title>잔류신호 · 모바일 연결</title>'+
    '<link rel="icon" href="data:,"><style>'+
    '*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:35px;color:#ede9db;'+
    'background:linear-gradient(90deg,#071014f7,#061014e6 39%,#03111755 90%),url(/relay.png) 74% center/cover #09191a;'+
    'font-family:"Malgun Gothic",sans-serif;word-break:keep-all}main{width:min(1060px,100%)}'+
    'h1{font:900 16px Arial;letter-spacing:4px;color:#fc9846}h2{font-size:clamp(25px,4vw,43px);margin:.32em 0}'+
    'p{max-width:380px;line-height:1.7;color:#d6e1da;font-size:17px;margin:.54em 0}svg{width:min(264px,72vw);display:block;'+
    'margin:26px 0 18px;background:white}a{color:#ffe0ac;font:bold clamp(13px,3vw,17px) monospace;text-decoration:none}'+
    'footer{margin-top:25px;line-height:1.6;color:#a9c1b8;font-size:14px}</style>'+
    '<main><h1>AFTERLINE</h1><h2>휴대폰에서 플레이</h2>'+
    '<p>PC와 같은 공유기의 와이파이에 연결한 뒤 휴대폰 카메라로 아래 코드를 스캔하세요.</p>'+
    '<svg role="img" aria-label="접속용 QR 코드" viewBox="-4 -4 33 33" shape-rendering="crispEdges"><path d="'+path+'"/></svg>'+
    '<a href="'+url+'">'+url+'</a>'+
    '<footer>진행 상황은 각 기기에 따로 저장됩니다.<br>게임 중에는 모바일 실행기 창을 열어 두세요.</footer></main></html>')
}
