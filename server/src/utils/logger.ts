import chalk from "chalk"

class Logger {
    info(message:string){
        console.info(chalk.green(`[INFO] ${message}`))
    }
    error(message:string){
        console.error(chalk.red(`[ERROR] ${message}`))
    }
    warn(message:string){
        console.warn(chalk.yellow(`[WARN] ${message}`))
    }
}

export default new Logger();