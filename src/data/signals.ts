// Three physical radio sets on the street side of otherwise procedural city blocks.
// These world locations are stable across seeds so a recorded transmission can name its destination.
export const frequencies = [
  {
    col:-1,row:-1,channel:'88.1',time:'18:31',location:'해원 마트',title:'돌아오는 버스',
    hint:'강변 교차로의 해원 마트 앞. 가로등 아래에서 잡음이 들린다.',
    voice:'막차 운전사',
    message:'막차는 방금 보냈습니다. 정류장엔 우산이 일곱 개나 남았는데, 탄 사람은 둘뿐입니다. 이걸 듣고 있다면 묵항으로 와요. 3번 하역장에 버스를 세워 두겠습니다.',
    reward:'고철 12개와 생수 2개',
  },
  {
    col:2,row:-1,channel:'92.7',time:'21:14',location:'묵항 하역장',title:'일곱 개의 우산',
    hint:'묵항 부두에서 컨테이너를 들어 올리던 주황색 기중기를 찾으세요.',
    voice:'야간 하역반',
    message:'기사님, 여기 있습니다. 강 건너에서 걸어온 다섯 명도요. 다들 젖어서 이를 딱딱 부딪치길래 한참 동안 문을 못 열었어요. 환자가 한 명 있어 백야 쪽으로 갑니다.',
    reward:'장비 또는 보급품과 연료 2개',
  },
  {
    col:4,row:0,channel:'103.5',time:'04:52',location:'백야 격리 병동',title:'여덟 번째 좌석',
    hint:'백야 격리구의 녹색 십자가가 있는 병동. 구급차 근처에 마지막 기록이 있다.',
    voice:'임시 병동 당직자',
    message:'전원 도착했습니다. 버스는 날이 밝는 대로 한 번 더 돌아갈 겁니다. 기사님이 앞자리는 꼭 하나 비워 두라고 하셨어요. 무전기를 들고 여기까지 온 당신을 위해서요.',
    reward:'응급 키트 2개와 억제제 1개',
  },
] as const

export function receiver(index:number) {
  const item=frequencies[index]
  return {x:(item.col+.5)*24+2.12,z:(item.row+.5)*24+7.42}
}
