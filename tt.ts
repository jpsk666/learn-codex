// class Counter {
//   count = 0

//   increment(): number {
//     return ++this.count
//   }
// }

// const first = new Counter()
// const second = new Counter()

// console.log(first.increment(), second.count)              // 1 0
// console.log(Object.hasOwn(first, "count"))                 // true
// console.log(Object.hasOwn(first, "increment"))             // false
// console.log(first.increment === second.increment)          // true
// console.log(Object.getPrototypeOf(first) === Counter.prototype) // true


class Animal {
    constructor(public name: string) { }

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
    override move(): string {
        return `${super.move()}` + `，尾巴在摇`
    }
}

const dog = new Dog("豆豆", "柴犬")

console.log(dog.describe()) // 豆豆（柴犬）
console.log(dog.move())     // 豆豆 正在移动
console.log(Object.getPrototypeOf(Dog.prototype) === Animal.prototype) // true