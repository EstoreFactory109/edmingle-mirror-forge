class serviceResponse<T>{
    success:boolean;
    status:number;
    message:string;
    data:T;
    constructor(success:boolean,status:number,message:string,data:T) {
        this.success = success;
        this.status = status;
        this.message = message;
        this.data = data;
    }
}

export default serviceResponse;