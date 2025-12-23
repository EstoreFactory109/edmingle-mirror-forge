class asyncError extends Error {
    status: number;
    error: Array<any>;
    stack?: string;
    
    constructor(status: number, message: string, error: Array<any>, stack?: string) {
        super(message);
        this.status = status;
        this.error = error;
        this.stack = stack;
        
        // Make message enumerable so it appears in JSON serialization
        Object.defineProperty(this, 'message', {
            value: message,
            enumerable: true,
            writable: true,
            configurable: true
        });
    }

    // Ensure proper JSON serialization
    toJSON() {
        return {
            status: this.status,
            message: this.message,
            error: this.error
        };
    }
}

export default asyncError;
