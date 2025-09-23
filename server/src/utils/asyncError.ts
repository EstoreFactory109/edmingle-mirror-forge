class asyncError extends Error{
    status:number;
    message:string;
    error:Array<any>;
    stack?:string
    constructor(status:number,message:string,error:Array<any>,stack?:string){
        super(message)
        this.status = status
        this.message = message
        this.error = error
        this.stack = stack
    }
}

export default asyncError;