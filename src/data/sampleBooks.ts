import type { BookRecord } from '../types/story';

export const SAMPLE_BOOKS: BookRecord[] = [
  {
    id: 'sample-loi-chao',
    title: 'Lời chào',
    author: 'Phạm Cúc',
    category: 'poem',
    themeColor: 'amber',
    storyAdaptation:
      'Có một bạn nhỏ rất ngoan ngoãn và lễ phép. Mỗi khi đi học về, bạn đều chạy lại khoanh tay chào mẹ thật to. Ra đến vườn thấy bà đang tưới cây, bạn cũng lễ phép chào bà. Khi đi chơi gặp ông đang đọc báo, bạn vui vẻ chào ông. Lời chào của bạn nhỏ giống như một bông hoa xinh xắn, mang lại niềm vui và nụ cười ấm áp cho cả gia đình đấy bé ạ!',
    lines: [
      { text: 'Đi về con chào mẹ', icon: '👩' },
      { text: 'Ra vườn cháu chào bà', icon: '👵' },
      { text: 'Ông làm việc trên nhà', icon: '👴' },
      { text: 'Cháu lên chào ông ạ!', icon: '🙇' },
      { text: 'Lời chào thân thương quá', icon: '💛' },
      { text: 'Làm mát ruột cả nhà', icon: '🏡' },
      { text: 'Đẹp hơn mọi bông hoa', icon: '🌸' },
      { text: 'Cháu kính yêu trao tặng', icon: '🎁' },
    ],
    interactivePrompts: [
      {
        label: 'Chào mẹ ạ!',
        phraseToSpeak: 'Con chào mẹ ạ! Con đi học mới về!',
        emoji: '👩',
        subtext: 'Đi về con chào mẹ',
        praiseMessage: 'Mẹ yêu con! Con ngoan và lễ phép lắm!',
      },
      {
        label: 'Chào ông bà!',
        phraseToSpeak: 'Cháu chào ông bà ạ! Cháu yêu ông bà nhiều!',
        emoji: '👵',
        subtext: 'Ra vườn cháu chào bà',
        praiseMessage: 'Ông bà cười thật tươi! Cháu ngoan quá đi thôi!',
      },
      {
        label: 'Tặng hoa yêu thương',
        phraseToSpeak: 'Lời chào của con đẹp như bông hoa xinh tặng cả nhà!',
        emoji: '🌸',
        subtext: 'Đẹp hơn mọi bông hoa',
        praiseMessage: 'Tuyệt vời quá! Bé là bông hoa ngoan của cả nhà!',
      },
    ],
    createdAt: Date.now() - 86400000,
    updatedAt: Date.now() - 86400000,
    isSample: true,
  },
  {
    id: 'sample-meo-con-di-hoc',
    title: 'Mèo con đi học',
    author: 'Phan Thị Vàng Anh',
    category: 'poem',
    themeColor: 'emerald',
    storyAdaptation:
      'Hôm nay trời nắng đẹp, bạn Mèo Con háo hức đi học lắm nhưng lại hơi ngại một xíu nên nghĩ ra đủ lý do. Mèo Con bảo đuôi mình bị ốm rồi kiếm cớ để ở nhà. Thế nhưng Cừu anh rất thông minh, nghe thấy thế liền bảo: "Ồ, nếu đuôi bị ốm thì phải cắt đuôi đi mới khỏi đấy!". Mèo Con nghe vậy giật mình, cuống quýt chạy vù tới lớp ngay lập tức. Từ đó Mèo Con chăm ngoan đi học mỗi ngày đấy bé ạ!',
    lines: [
      { text: 'Hôm nay trời nắng chang chang', icon: '☀️' },
      { text: 'Mèo con đi học chẳng mang thứ gì', icon: '🐱' },
      { text: 'Chỉ mang một cái bút chì', icon: '✏️' },
      { text: 'Và mang một mẩu bánh mì con con.', icon: '🥖' },
    ],
    interactivePrompts: [
      {
        label: 'Chuẩn bị cặp sách',
        phraseToSpeak: 'Bé nhớ mang cặp sách, bút chì và hộp màu khi đi học nhé!',
        emoji: '🎒',
        subtext: 'Chỉ mang một cái bút chì',
        praiseMessage: 'Hoan hô! Bé tự soạn đồ đi học giỏi quá!',
      },
      {
        label: 'Bắt chước tiếng mèo',
        phraseToSpeak: 'Meo meo meo! Chào buổi sáng, mình đi học đây!',
        emoji: '🐱',
        subtext: 'Mèo con đi học',
        praiseMessage: 'Meo meo! Tiếng mèo của bé dễ thương quá đi!',
      },
      {
        label: 'Ăn sáng no bụng',
        phraseToSpeak: 'Ăn sáng thật ngon để có nhiều năng lượng vui chơi nào!',
        emoji: '🥖',
        subtext: 'Một mẩu bánh mì con con',
        praiseMessage: 'Giỏi lắm! Bé ăn ngoan sẽ mau lớn và khỏe mạnh!',
      },
    ],
    createdAt: Date.now() - 43200000,
    updatedAt: Date.now() - 43200000,
    isSample: true,
  },
];
