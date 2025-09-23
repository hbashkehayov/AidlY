// Simple JavaScript test to verify Jest is working
describe('Sample Test Suite', () => {
  test('basic math operations', () => {
    expect(2 + 2).toBe(4)
    expect(5 - 3).toBe(2)
    expect(3 * 4).toBe(12)
    expect(10 / 2).toBe(5)
  })

  test('string operations', () => {
    expect('hello' + ' ' + 'world').toBe('hello world')
    expect('test'.toUpperCase()).toBe('TEST')
    expect('TEST'.toLowerCase()).toBe('test')
  })

  test('array operations', () => {
    const arr = [1, 2, 3, 4, 5]
    expect(arr.length).toBe(5)
    expect(arr.includes(3)).toBe(true)
    expect(arr.indexOf(4)).toBe(3)
  })

  test('object operations', () => {
    const obj = { name: 'John', age: 30 }
    expect(obj.name).toBe('John')
    expect(obj.age).toBe(30)
    expect(Object.keys(obj)).toEqual(['name', 'age'])
  })

  test('boolean operations', () => {
    expect(true).toBe(true)
    expect(false).toBe(false)
    expect(!true).toBe(false)
    expect(!false).toBe(true)
  })

  test('null and undefined', () => {
    expect(null).toBeNull()
    expect(undefined).toBeUndefined()
    expect(null).not.toBeUndefined()
    expect(undefined).not.toBeNull()
  })
})