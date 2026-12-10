import ApiError from "../utils/ApiError.js";

function validator(schema, source = "body") {
  // trả về middleware để dùng cho toàn bộ dự án
  return (req, res, next) => {
    // lấy nguồn của request body, param, query và mặc định là body nếu dùng nguồn khác thì thay vào
    const data = req[source];

    // lấy giá trị của joi trả về  { value: ..., error: ...} nếu đúng thì error undefined còn sai thì  error: ValidationError {...}
    const { value, error } = schema.validate(data, {
      abortEarly: false, //Joi sẽ báo đầy đủ các lỗi
      stripUnknown: true, //stripUnknown bỏ những field không có trong joi
    });

    if (error) {
      return next(new ApiError(400, error.details[0].message));
    }

    //chuyển đổi (transform) dữ liệu
    // nếu source là query thì không ghi đè lên vì query không được phép ghi đè ở Express 5 nên tạo 1 object bao bọc bên ngoài

    // if (req.validated === null || req.validated === undefined) {
    //   req.validated = {};
    // } tương tương
    req.validated ??= {};
    req.validated[source] = value;

    /**
     * sau khi Middleware validate body : validator(createLotSchema) do đã gán sẵn source là body
        req = {
            body:{...},
            query:{...},
            params:{...},
            validated:{
                body:{
                    title:"Shrimp"
                }
            }
        }

        sau khi Middleware validate query: validator(querySchema,"query")
          req = {
              validated:{
                  body:{
                      title:"Shrimp"
                  },
                  query:{
                      page:1
                  }
              }
          }

          sau khi Middleware validate params : validator(paramSchema,"params")
            req.validated = {
                body:{
                    title:"Shrimp"
                },
                query:{
                    page:1
                },
                params:{
                    id:5
                }
     */
    next();
  };
}

export default validator;
