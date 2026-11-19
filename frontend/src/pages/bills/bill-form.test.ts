import { describe, expect, it } from 'vitest';
import { equalNote, formatVnd, pickerLists, shares, summary, toAmount } from './bill-form';

describe('amounts', () => {
  it('reads digits only, however they are typed', () => {
    expect(toAmount('1.250.000')).toBe(1_250_000);
    expect(toAmount('1 250 000đ')).toBe(1_250_000);
    expect(toAmount('')).toBe(0);
    expect(toAmount('abc')).toBe(0);
  });

  it('writes Vietnamese thousands separators, and nothing for zero', () => {
    expect(formatVnd(1_250_000)).toBe('1.250.000');
    expect(formatVnd(0)).toBe('');
  });
});

describe('shares and the summary line', () => {
  it('previews an equal split exactly as the server stores it, remainder to the first picked', () => {
    expect([...shares(100_000, ['3', '1', '2'], 1, {}).entries()]).toEqual([
      ['3', 33_334],
      ['1', 33_333],
      ['2', 33_333],
    ]);
    expect(summary(90_000, ['1', '2', '3'], 1, {})).toEqual({ text: '3 người, mỗi người 30.000 đ', off: false });
    expect(summary(100_000, ['1', '2', '3'], 1, {}).text).toBe('3 người, mỗi người 33.333 đến 33.334 đ');
  });

  it('says how far a custom split is from the total', () => {
    expect(summary(100_000, ['1', '2'], 2, { 1: 30_000, 2: 50_000 })).toEqual({ text: 'Còn thiếu 20.000 đ', off: true });
    expect(summary(100_000, ['1', '2'], 2, { 1: 60_000, 2: 50_000 })).toEqual({ text: 'Chia thừa 10.000 đ', off: true });
    expect(summary(100_000, ['1', '2'], 2, { 1: 50_000, 2: 50_000 })).toEqual({ text: '2 người, đã chia đủ 100.000 đ', off: false });
  });
});

describe('the picker lists', () => {
  const people = [
    { memberId: '1', fullName: 'Nguyễn Minh Anh' },
    { memberId: '2', fullName: 'Trần Gia Bảo' },
    { memberId: '3', fullName: 'Lê Thu Hà' },
    { memberId: '4', fullName: 'Đỗ Tuấn Kiệt' },
    { memberId: '5', fullName: 'Vũ Đức Anh' },
  ];
  const names = (ms: { fullName: string }[]) => ms.map((m) => m.fullName);

  it('puts the picked first, in the order they were ticked, and leaves them out of the rest', () => {
    const { picked, rest } = pickerLists(people, ['3', '1'], '');
    expect(names(picked)).toEqual(['Lê Thu Hà', 'Nguyễn Minh Anh']);
    expect(names(rest)).toEqual(['Vũ Đức Anh', 'Trần Gia Bảo', 'Đỗ Tuấn Kiệt']);
  });

  it('sorts the rest by given name, then the whole name', () => {
    expect(names(pickerLists(people, [], '').rest)).toEqual(['Nguyễn Minh Anh', 'Vũ Đức Anh', 'Trần Gia Bảo', 'Lê Thu Hà', 'Đỗ Tuấn Kiệt']);
  });

  it('searches the rest with or without diacritics, and never hides the picked', () => {
    expect(names(pickerLists(people, ['2'], 'duc').rest)).toEqual(['Vũ Đức Anh']);
    expect(names(pickerLists(people, ['2'], 'KIỆT').rest)).toEqual(['Đỗ Tuấn Kiệt']);
    expect(names(pickerLists(people, ['2'], 'kiet').picked)).toEqual(['Trần Gia Bảo']);
  });

  it('drops a picked id that is no longer among the people', () => {
    expect(names(pickerLists(people, ['9', '4'], '').picked)).toEqual(['Đỗ Tuấn Kiệt']);
  });
});

describe('equalNote', () => {
  it('says an even split is even', () => {
    expect(equalNote(600_000, 6)).toEqual({ each: '100.000 đ', text: 'Chia đều, không lệch đồng nào.' });
  });
  it('says who pays the odd đồng', () => {
    expect(equalNote(100_000, 3)).toEqual({ each: '33.333 đến 33.334 đ', text: 'Chia đều, 1 người đầu danh sách trả thêm 1 đ.' });
  });
  it('says nothing without an amount or people', () => {
    expect(equalNote(0, 3)).toBeNull();
    expect(equalNote(100, 0)).toBeNull();
  });
});
