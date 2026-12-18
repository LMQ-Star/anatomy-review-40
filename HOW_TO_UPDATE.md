# 如何更新题库

最简单：把要增删改的题目告诉维护者（或 AI），重新生成 `data.js` 后提交到 GitHub。

`data.js` 的结构：

```js
window.__DATA__ = {
  meta: { title, goal, version, book },
  items: [
    {
      id: 'ext-s-1',
      type: 'single',          // single / multi / judge / fill / term / short
      chapter: '运动系统',       // 运动系统 / 内脏学 / 脉管系统 / 感觉器 / 神经系统
      stem: '题干',
      options: ['A 选项', 'B 选项'], // 判断题用 ['对','错']；自测卡为 []
      ans: 'A',                // multi 用 'ABC'；judge 用 '对'/'错'；其他用答案文本
      explain: '解析',
      source: '资料来源',
      origin: '自动拓展·资料', // 资料原题 / 资料改写 / 拓展 / 自动拓展·资料 / 自动拓展·教材原文
      order: 700
    }
  ],
  notes: [ { title, body, chapter, source } ],
  mock: { ... }
};
```

注意：

- `id` 不能重复，若改 id 旧的学习记录无法对应
- `options` 的字母由顺序决定，`ans` 用 A-E
- 多选题 `ans` 写成排好序的字母串，如 `ABC`
- 填空题/名解/简答的 `ans` 是参考答案文本
- 新增题目的 `order` 建议递增，`origin` 必须标注
- 改完提交，GitHub Pages 会自动重新发布
