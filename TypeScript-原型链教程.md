# TypeScript 原型链：从属性查找到类继承

学完这篇，你应该能看着一行 `dog.speak()`，说清楚方法存在哪、JavaScript 去哪里找它，以及调用时 `this` 指向谁。

每段 TypeScript 示例可以单独放进 `demo.ts`，在已配置好的 `learn-codex` 仓库根目录运行 `npx tsx demo.ts`。先猜输出，再对照注释。

## 1. 对象本身没有这个属性，为什么还能读到？

```ts
const defaults = { theme: "light" }
const settings = { name: "Ada" }

Object.setPrototypeOf(settings, defaults)

const view = settings as typeof settings & typeof defaults

console.log(view.name)                     // Ada
console.log(view.theme)                    // light
console.log(Object.hasOwn(view, "theme"))   // false
console.log("theme" in view)                // true
```

读取属性时，JavaScript 先查对象的**自有属性**。找不到就查它的原型，再沿原型继续查找。到 `null` 仍未找到时，读取结果是 `undefined`。

```text
settings { name } → defaults { theme } → Object.prototype → null
```

`Object.setPrototypeOf` 改变运行时的查找关系。`as` 类型断言告诉 TypeScript 可以按交叉类型检查 `view`，其中 `&` 表示同时具有两种类型的成员。删除断言后，运行时查找关系仍然成立，但 TypeScript 会对 `settings.theme` 报错，因为它从对象字面量只推断出 `name`。这里用手动设置原型来观察机制，后面的类示例会让 TypeScript 自动推断成员。

试一试：在最后加入 `view.theme = "dark"`，然后分别打印 `view.theme`、`defaults.theme` 和 `Object.hasOwn(view, "theme")`。本例中的普通赋值会在实例上创建同名属性，随后读取优先命中这个属性。这叫**属性遮蔽**。

## 2. `class` 把每个实例的数据和共享方法放在哪里？

```ts
class Counter {
  count = 0

  increment(): number {
    return ++this.count
  }
}

const first = new Counter()
const second = new Counter()

console.log(first.increment(), second.count)              // 1 0
console.log(Object.hasOwn(first, "count"))                 // true
console.log(Object.hasOwn(first, "increment"))             // false
console.log(first.increment === second.increment)          // true
console.log(Object.getPrototypeOf(first) === Counter.prototype) // true
```

- **`new Counter()`** 创建实例，并把实例的原型设为 `Counter.prototype`。
- **`count = 0`** 为每个实例初始化自己的字段。
- **`increment() { … }`** 把普通实例方法放到 `Counter.prototype`，各实例读取的是同一个函数。
- **`first.increment()`** 通过原型找到函数，通过点号左侧的 `first` 确定这次调用的 `this`。因此共享方法可以读写各实例自己的状态。

记住这两个表达式。`Counter.prototype` 是类提供给实例使用的原型对象，`Object.getPrototypeOf(first)` 则读取 `first` 的实际原型。在这个例子中，两者指向同一个对象。

## 3. `extends` 如何复用父类行为？

```ts
class Animal {
  constructor(public name: string) {}

  describe(): string {
    return this.name
  }

  move(): string {
    return `${this.name} 正在移动`
  }
}

class Dog extends Animal {
  constructor(name: string, public breed: string) {
    super(name)
  }

  override describe(): string {
    return `${super.describe()}（${this.breed}）`
  }
}

const dog = new Dog("豆豆", "柴犬")

console.log(dog.describe()) // 豆豆（柴犬）
console.log(dog.move())     // 豆豆 正在移动
console.log(Object.getPrototypeOf(Dog.prototype) === Animal.prototype) // true
```

```text
dog { name, breed }
  → Dog.prototype { describe }
  → Animal.prototype { describe, move }
  → Object.prototype
  → null
```

- **`extends Animal`** 建立原型关系，TypeScript 也据此让 `Dog` 实例拥有父类公开成员的类型。`dog.move()` 会沿链找到 `Animal.prototype.move`。
- **`constructor(public name: string)`** 是 TypeScript 参数属性的简写，同时声明实例属性，并用构造参数初始化它。`breed` 用了同一种写法。
- **`super(name)`** 执行父类构造函数，初始化当前实例的父类部分。在派生类构造函数中，需要先调用 `super()` 才能访问 `this`。
- **`override describe()`** 表明有意覆盖父类方法。父类方法如果改名，TypeScript 会在这处覆盖声明上报错。运行时由原型链上的查找顺序决定优先找到子类方法。
- **`super.describe()`** 从父类原型查找方法，调用时 `this` 仍是当前的 `dog`。这样可以保留父类描述，再补上子类信息。

如果父类的静态方法被子类调用，例如 `Dog.someStaticMethod()`，查找走的是类本身的链 `Dog → Animal`。实例方法走的是上图中经过 `Dog.prototype` 的链。

## 4. `extends` 和 `implements` 各解决什么问题？

```ts
interface Describable {
  describe(): string
}

class Label implements Describable {
  describe(): string {
    return "商品标签"
  }
}

function printDescription(item: Describable): void {
  console.log(item.describe())
}

printDescription(new Label())                          // 商品标签
printDescription({ describe: () => "手写标签" })       // 手写标签
```

`implements` 让 TypeScript 检查类是否满足接口。接口和 `implements` 在生成的 JavaScript 中会被擦除，所以这条声明不会接入任何父类实现。函数接收任何具有匹配 `describe()` 方法的对象，这体现了 TypeScript 的**结构类型**。

选设计时，先看调用方需要什么。多个对象只需要提供同一种操作时，用接口表达约定即可。有明确的父子关系，需要共用初始化逻辑和方法时，可以用 `extends`。如果只是想借用一项能力，例如给许多互不相关的对象添加日志，通常可以把日志对象作为依赖传进去，由调用方组合它们。

## 5. 动手巩固

1. 在计数器例子中创建两个实例，让第一个加两次。预测两个实例的 `count`，再验证它们的 `increment` 是否仍然是同一个函数。
2. 给 `Dog` 添加 `override move()`，先调用 `super.move()`，再拼接“，尾巴在摇”。说出两次方法查找分别从哪里开始，以及两次调用的 `this`。
3. 保持 `printDescription` 不动，再写一个普通对象传进去。删掉对象的 `describe` 后，用编辑器查看报错，思考编译器检查的是哪项约定。

第二题可以写成 `override move(): string { return super.move() + "，尾巴在摇" }`。调用 `dog.move()` 从实例开始查找，在 `Dog.prototype` 找到覆盖方法。`super.move()` 从 `Animal.prototype` 开始查找，两次调用的 `this` 都是 `dog`。
