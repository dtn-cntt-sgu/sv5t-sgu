"""Bộ test retrieval cho 49 FAQ trong raw_data/FAQ_no_count.md.

Mỗi FAQ có câu gốc và đúng 3 paraphrase được viết sẵn. ``eval_set`` chỉ
chứa 147 paraphrase dạng (query, position); position bắt đầu từ 1 và lấy
theo metadata của FAQ, không phải chỉ số của danh sách chunk.

Chạy ``python testset.py`` để in câu gốc rồi đến 3 paraphrase của từng FAQ.
Import module không in dữ liệu và không gọi embedding/search.
"""

from collections.abc import Callable, Iterable


FAQ_TEST_CASES = [
    {
        "position": 1,
        "original": 'Cần những tiêu chí nào để xét danh hiệu "Sinh viên 5 tốt"?',
        "paraphrases": (
            "Muốn được công nhận SV5T thì phải đáp ứng những tiêu chí gì?",
            "ad ơi sinh viên 5 tốt xét trên những tiêu chí nào vậy?",
            "Cho mình biết các tiêu chí để xét danh hiệu Sinh viên 5 tốt.",
        ),
    },
    {
        "position": 2,
        "original": 'Khi nào mở đăng ký xét duyệt danh hiệu "Sinh viên 5 tốt"?',
        "paraphrases": (
            "Khi nào bắt đầu đăng ký SV5T?",
            "ad ơi bao giờ mở cổng nộp hồ sơ sinh viên 5 tốt?",
            "Thời gian nào bắt đầu đăng ký xét danh hiệu Sinh viên 5 tốt?",
        ),
    },
    {
        "position": 3,
        "original": "Liên Chi hội muốn đạt “Tập thể Sinh viên 5 tốt” cần điều kiện gì?",
        "paraphrases": (
            "Điều kiện xét Tập thể SV5T dành cho Liên Chi hội là gì?",
            "Liên Chi hội khoa mình phải đáp ứng những yêu cầu nào để đạt tập thể sinh viên 5 tốt?",
            "Muốn đề nghị công nhận Liên Chi hội là Tập thể Sinh viên 5 tốt thì cần các tiêu chuẩn nào?",
        ),
    },
    {
        "position": 4,
        "original": 'Muốn xét danh hiệu "Sinh viên 5 tốt" cấp Trường thì phải đạt cấp nào trước?',
        "paraphrases": (
            "Trước khi xét SV5T cấp trường, mình cần có danh hiệu ở cấp nào?",
            "Chưa đạt sinh viên 5 tốt cấp khoa thì có đăng ký cấp trường được không?",
            "Danh hiệu cấp nào là điều kiện để được xét Sinh viên 5 tốt cấp Trường?",
        ),
    },
    {
        "position": 5,
        "original": "Chi hội muốn đạt “Tập thể Sinh viên 5 tốt” cần điều kiện gì?",
        "paraphrases": (
            "Một Chi hội cần đáp ứng tiêu chuẩn nào để được công nhận Tập thể SV5T?",
            "Chi hội lớp em muốn đạt tập thể sinh viên 5 tốt thì cần những gì?",
            "Các điều kiện xét danh hiệu Tập thể Sinh viên 5 tốt ở cấp Chi hội là gì?",
        ),
    },
    {
        "position": 6,
        "original": "Ngoài tiêu chuẩn bắt buộc, SV5T tiêu biểu cần đạt thêm gì?",
        "paraphrases": (
            "SV5T tiêu biểu phải có thêm thành tích nào ngoài các điều kiện bắt buộc?",
            "Đủ phần bắt buộc rồi thì em cần thêm gì để được xét sinh viên 5 tốt tiêu biểu?",
            "Những tiêu chuẩn bổ sung để xét danh hiệu SV5T tiêu biểu gồm những gì?",
        ),
    },
    {
        "position": 7,
        "original": 'Có các cấp danh hiệu "Sinh viên 5 tốt" nào?',
        "paraphrases": (
            "Danh hiệu SV5T được chia thành những cấp nào?",
            "Sinh viên 5 tốt có mấy cấp, từ thấp đến cao ra sao?",
            "Ngoài cấp trường thì còn những cấp xét Sinh viên 5 tốt nào nữa?",
        ),
    },
    {
        "position": 8,
        "original": 'Muốn đạt "Sinh viên 5 tốt" tiêu biểu cần thêm điều kiện gì?',
        "paraphrases": (
            "Các điều kiện bắt buộc để trở thành Sinh viên 5 tốt tiêu biểu là gì?",
            "Em muốn xét SV5T tiêu biểu thì cần đáp ứng những yêu cầu bắt buộc nào?",
            "Tiêu chuẩn bắt buộc của danh hiệu sinh viên 5 tốt tiêu biểu khác mức thông thường thế nào?",
        ),
    },
    {
        "position": 9,
        "original": "Thành tích được tính trong khoảng thời gian nào?",
        "paraphrases": (
            "Hồ sơ SV5T được dùng thành tích từ tháng nào đến tháng nào?",
            "Mốc thời gian hợp lệ của các thành tích kê khai là khi nào?",
            "Thành tích trong giai đoạn nào mới được tính khi xét sinh viên 5 tốt?",
        ),
    },
    {
        "position": 10,
        "original": "Nộp hồ sơ như thế nào?",
        "paraphrases": (
            "Mình phải gửi hồ sơ xét SV5T bằng cách nào?",
            "ad hướng dẫn em cách nộp hồ sơ sinh viên 5 tốt với.",
            "Hồ sơ đề cử Sinh viên 5 tốt nộp ở đâu và theo hình thức gì?",
        ),
    },
    {
        "position": 11,
        "original": 'Phong trào "Sinh viên 5 tốt" hướng đến việc xây dựng hình ảnh sinh viên như thế nào?',
        "paraphrases": (
            "Phong trào SV5T muốn xây dựng mẫu sinh viên như thế nào?",
            "Mục tiêu của phong trào sinh viên 5 tốt đối với hình ảnh người sinh viên là gì?",
            "Sinh viên được định hướng phát triển ra sao thông qua phong trào Sinh viên 5 tốt?",
        ),
    },
    {
        "position": 12,
        "original": "Minh chứng cho thành tích cần như thế nào?",
        "paraphrases": (
            "Giấy tờ chứng minh thành tích phải đáp ứng yêu cầu gì?",
            "Minh chứng nộp kèm hồ sơ SV5T có cần chữ ký và đóng dấu không?",
            "Mình cần chuẩn bị minh chứng thành tích thế nào để hợp lệ?",
        ),
    },
    {
        "position": 13,
        "original": "Quy trình xét chọn cấp Trường gồm những bước nào?",
        "paraphrases": (
            "Việc xét chọn SV5T cấp trường diễn ra theo trình tự nào?",
            "Từ lúc Chi hội đề cử đến lúc trường công nhận thì hồ sơ đi qua những bước gì?",
            "Cho em biết các bước xét duyệt danh hiệu Sinh viên 5 tốt cấp Trường.",
        ),
    },
    {
        "position": 14,
        "original": "Ai tham gia hội đồng xét chọn danh hiệu?",
        "paraphrases": (
            "Hội đồng xét SV5T gồm những thành phần nào?",
            "Những ai tham gia xét chọn sinh viên 5 tốt ở từng cấp?",
            "Thành viên hội đồng xét danh hiệu tại Chi hội, khoa và trường là ai?",
        ),
    },
    {
        "position": 15,
        "original": "Ai công nhận danh hiệu cấp Trường và sinh viên nhận được gì?",
        "paraphrases": (
            "Đơn vị nào công nhận SV5T cấp trường và trao giấy gì cho sinh viên?",
            "Đạt sinh viên 5 tốt cấp trường thì ai chứng nhận và em được nhận gì?",
            "Cơ quan nào quyết định công nhận danh hiệu cấp Trường, kèm theo hình thức chứng nhận nào?",
        ),
    },
    {
        "position": 16,
        "original": "Tiêu chuẩn bắt buộc về đạo đức gồm những gì?",
        "paraphrases": (
            "Phần Đạo đức tốt có những yêu cầu bắt buộc nào?",
            "Muốn đạt tiêu chí đạo đức khi xét SV5T thì bắt buộc phải đáp ứng những gì?",
            "Cho mình danh sách các điều kiện bắt buộc của tiêu chuẩn Đạo đức tốt.",
        ),
    },
    {
        "position": 17,
        "original": "Điểm rèn luyện bao nhiêu thì đủ điều kiện?",
        "paraphrases": (
            "Cần tối thiểu bao nhiêu điểm rèn luyện để xét SV5T?",
            "Điểm rèn luyện của em phải đạt mức nào mới đủ xét sinh viên 5 tốt?",
            "Ngưỡng điểm rèn luyện cho SV5T thông thường và tiêu biểu là bao nhiêu?",
        ),
    },
    {
        "position": 18,
        "original": "Mình chưa phải Đoàn viên thì có bị yêu cầu xếp loại Đoàn viên không?",
        "paraphrases": (
            "Chưa vào Đoàn thì có cần kết quả đánh giá chất lượng Đoàn viên khi xét SV5T không?",
            "Em không phải Đoàn viên, có bắt buộc phải được xếp loại hoàn thành xuất sắc nhiệm vụ không?",
            "Yêu cầu xếp loại Đoàn viên có áp dụng cho Hội viên chưa tham gia Đoàn không?",
        ),
    },
    {
        "position": 19,
        "original": "Ngoài tiêu chuẩn bắt buộc, cần đạt thêm gì về đạo đức?",
        "paraphrases": (
            "Đạo đức tốt cần thêm thành tích gì ngoài các điều kiện bắt buộc?",
            "Em đã đủ phần đạo đức bắt buộc rồi thì phải bổ sung tiêu chuẩn nào nữa?",
            "Các tiêu chuẩn bổ sung của mục Đạo đức tốt gồm những hoạt động hay danh hiệu nào?",
        ),
    },
    {
        "position": 20,
        "original": "Đạt Sao tháng “Thanh niên SGU nghĩ đúng – sống đẹp” có được tính không?",
        "paraphrases": (
            "Danh hiệu Sao tháng Thanh niên SGU nghĩ đúng – sống đẹp có dùng xét SV5T được không?",
            "Em được Sao tháng SGU nghĩ đúng sống đẹp thì có được tính vào Đạo đức tốt không?",
            "Được tuyên dương Sao tháng Thanh niên SGU nghĩ đúng – sống đẹp có đáp ứng tiêu chuẩn đạo đức bổ sung không?",
        ),
    },
    {
        "position": 21,
        "original": "Làm việc tốt như nhặt được của rơi, giúp đỡ người gặp nạn có được tính không?",
        "paraphrases": (
            "Nhặt của rơi trả lại hoặc giúp người gặp nạn có được ghi nhận khi xét SV5T không?",
            "Em có hành động cứu giúp người khó khăn thì được tính vào Đạo đức tốt trong trường hợp nào?",
            "Những việc tốt như cứu người, bắt cướp hay giúp người neo đơn cần điều kiện gì để được xét?",
        ),
    },
    {
        "position": 22,
        "original": "Điểm trung bình học tập bao nhiêu thì đủ?",
        "paraphrases": (
            "GPA tối thiểu để xét SV5T là bao nhiêu?",
            "Điểm học tập hệ 4 phải từ mấy chấm mới đủ điều kiện sinh viên 5 tốt?",
            "Ngưỡng điểm trung bình năm học của ngành thường và khối kỹ thuật khi xét SV5T là bao nhiêu?",
        ),
    },
    {
        "position": 23,
        "original": "Điểm trung bình học tập được tính như thế nào?",
        "paraphrases": (
            "Cách tính GPA dùng để xét SV5T như thế nào?",
            "Khi tính điểm trung bình xét sinh viên 5 tốt có lấy môn thể chất và quốc phòng không?",
            "Điểm trung bình học tập để xét danh hiệu được tính theo công thức và các học phần nào?",
        ),
    },
    {
        "position": 24,
        "original": "Mình có nợ môn thì có được xét không?",
        "paraphrases": (
            "Còn nợ học phần thì có đủ điều kiện xét SV5T không?",
            "Em đang nợ môn trong năm học, vậy có được đăng ký sinh viên 5 tốt không?",
            "Chưa hoàn thành môn học hoặc chứng chỉ trong năm xét có bị loại hồ sơ SV5T không?",
        ),
    },
    {
        "position": 25,
        "original": "Ngoài điểm học tập hệ 4, cần đạt thêm gì về học tập?",
        "paraphrases": (
            "Ngoài GPA thì tiêu chí Học tập tốt còn yêu cầu thêm thành tích nào?",
            "Đủ điểm trung bình rồi, em cần thêm gì để đạt phần học tập của SV5T?",
            "Những tiêu chuẩn học tập bổ sung ngoài điểm số gồm các hoạt động nào?",
        ),
    },
    {
        "position": 26,
        "original": "Đề tài nghiên cứu khoa học cần đạt mức nào?",
        "paraphrases": (
            "Đề tài NCKH phải được nghiệm thu ở mức nào mới được tính xét SV5T?",
            "Nghiên cứu khoa học của em cần đạt loại gì và được hội đồng cấp nào công nhận?",
            "Yêu cầu về kết quả nghiệm thu và thời gian thực hiện đề tài nghiên cứu khoa học là gì?",
        ),
    },
    {
        "position": 27,
        "original": "Cuộc thi chuyên môn nào thì được tính?",
        "paraphrases": (
            "Giải cuộc thi chuyên môn ở cấp nào và do ai tổ chức thì được xét SV5T?",
            "Muốn dùng thành tích thi chuyên môn cho Học tập tốt thì cuộc thi và mức giải cần đáp ứng gì?",
            "Những cuộc thi chuyên môn nào được chấp nhận khi xét tiêu chí học tập?",
        ),
    },
    {
        "position": 28,
        "original": "Tham gia CLB học thuật cần minh chứng gì?",
        "paraphrases": (
            "Cần giấy tờ gì để chứng minh hoạt động ở câu lạc bộ học thuật?",
            "Em sinh hoạt CLB học thuật thì phải xin chứng nhận như thế nào để xét SV5T?",
            "Minh chứng hợp lệ cho việc tham gia câu lạc bộ về học thuật là gì?",
        ),
    },
    {
        "position": 29,
        "original": "Cần đạt gì về thể lực?",
        "paraphrases": (
            "Các điều kiện để đạt tiêu chí Thể lực tốt là gì?",
            "Xét sinh viên 5 tốt thì phần sức khỏe, thể thao cần đáp ứng những yêu cầu nào?",
            "Em cần thành tích hoặc chứng nhận nào để được công nhận Thể lực tốt?",
        ),
    },
    {
        "position": 30,
        "original": "Sát hạch thể lực do đơn vị khác tổ chức có được công nhận không?",
        "paraphrases": (
            "Thi kiểm tra thể lực ở đơn vị ngoài trường thì kết quả có được dùng xét SV5T không?",
            "Em sát hạch sức khỏe do nơi khác tổ chức thì cần minh chứng gì để được chấp nhận?",
            "Kết quả sát hạch thể lực của đơn vị khác phải đáp ứng điều kiện nào mới được công nhận?",
        ),
    },
    {
        "position": 31,
        "original": "Giải thể thao điện tử (eSports) có được tính không?",
        "paraphrases": (
            "Đạt giải eSports có đáp ứng tiêu chí Thể lực tốt không?",
            "Em có giải thi đấu game thì dùng để xét thể lực trong SV5T được không?",
            "Thành tích ở hội thao môn thể thao điện tử có được chấp nhận khi xét sinh viên 5 tốt không?",
        ),
    },
    {
        "position": 32,
        "original": "Sinh viên khuyết tật có tiêu chuẩn thể lực riêng không?",
        "paraphrases": (
            "Tiêu chí Thể lực tốt áp dụng cho sinh viên khuyết tật như thế nào?",
            "Em là sinh viên khuyết tật thì phần rèn luyện thể thao có quy định riêng không?",
            "Người học khuyết tật cần đáp ứng yêu cầu thể lực nào để xét SV5T?",
        ),
    },
    {
        "position": 33,
        "original": "Cần đạt gì về tình nguyện?",
        "paraphrases": (
            "Muốn đạt tiêu chí Tình nguyện tốt thì cần những điều kiện nào?",
            "Phần tình nguyện trong hồ sơ SV5T yêu cầu các hoạt động hay thành tích gì?",
            "Em phải đáp ứng những tiêu chuẩn nào về hoạt động cộng đồng để xét sinh viên 5 tốt?",
        ),
    },
    {
        "position": 34,
        "original": "05 ngày tình nguyện có cần liên tục không? Tính thế nào?",
        "paraphrases": (
            "Năm ngày tình nguyện có bắt buộc phải tham gia liền nhau không?",
            "Em đi tình nguyện rải rác nhiều đợt trong năm thì có cộng dồn đủ 5 ngày được không?",
            "Số ngày tình nguyện được cộng như thế nào, có cần đủ một đợt 5 ngày liên tiếp không?",
        ),
    },
    {
        "position": 35,
        "original": "Có ví dụ cụ thể về cách tính 05 ngày không?",
        "paraphrases": (
            "Cho mình một ví dụ cộng các hoạt động để đủ 5 ngày tình nguyện.",
            "ad minh họa cách ghép các ngày tham gia tình nguyện cho đủ năm ngày với.",
            "Có trường hợp cụ thể nào cho thấy cách tính đủ 05 ngày hoạt động tình nguyện không?",
        ),
    },
    {
        "position": 36,
        "original": "Hiến máu tình nguyện có được tính không?",
        "paraphrases": (
            "Đi hiến máu có được cộng vào hoạt động tình nguyện để xét SV5T không?",
            "Một lần hiến máu tình nguyện có được ghi nhận khi xét sinh viên 5 tốt không?",
            "Hoạt động hiến máu có được tính cho tiêu chí tình nguyện và danh hiệu SV5T tiêu biểu không?",
        ),
    },
    {
        "position": 37,
        "original": "Minh chứng cho hoạt động tình nguyện là gì?",
        "paraphrases": (
            "Tham gia tình nguyện xong thì cần giấy xác nhận của ai?",
            "Em phải nộp minh chứng nào để chứng minh các hoạt động tình nguyện?",
            "Đơn vị nào được xác nhận hoạt động tình nguyện cho hồ sơ SV5T?",
        ),
    },
    {
        "position": 38,
        "original": "Tiêu chí Hội nhập tốt gồm những phần nào?",
        "paraphrases": (
            "Hội nhập tốt được chia thành những nội dung nào?",
            "Phần hội nhập của SV5T gồm các mục gì và phải đạt ở từng mục ra sao?",
            "Các nhóm tiêu chuẩn trong tiêu chí Hội nhập tốt là những nhóm nào?",
        ),
    },
    {
        "position": 39,
        "original": "Về ngoại ngữ, cần đạt gì?",
        "paraphrases": (
            "Tiêu chuẩn ngoại ngữ để xét SV5T gồm những lựa chọn nào?",
            "Em cần đáp ứng yêu cầu gì về tiếng Anh hoặc ngoại ngữ để đạt Hội nhập tốt?",
            "Có thể dùng chứng chỉ, điểm môn học hay giải thi nào để đạt phần ngoại ngữ?",
        ),
    },
    {
        "position": 40,
        "original": "Chứng chỉ B1 đã hết hạn thì có được tính không?",
        "paraphrases": (
            "Bằng tiếng Anh B1 hết thời hạn còn dùng xét SV5T được không?",
            "Chứng chỉ B1 của em đã quá hạn, có bị từ chối khi nộp hồ sơ không?",
            "Xét sinh viên 5 tốt có yêu cầu chứng chỉ B1 phải còn hiệu lực không?",
        ),
    },
    {
        "position": 41,
        "original": "IELTS, TOEIC, TOEFL có được quy đổi tương đương B1 không?",
        "paraphrases": (
            "Có thể dùng bằng IELTS hoặc TOEIC thay cho chứng chỉ B1 khi xét SV5T không?",
            "Chứng chỉ TOEFL có được đổi sang mức tương đương B1 để xét ngoại ngữ không?",
            "Việc quy đổi IELTS, TOEIC và TOEFL sang trình độ B1 có được chấp nhận không?",
        ),
    },
    {
        "position": 42,
        "original": "Mình học chuyên ngành Ngoại ngữ thì chứng chỉ tính thế nào?",
        "paraphrases": (
            "Sinh viên ngành Ngoại ngữ phải dùng chứng chỉ của ngoại ngữ nào để xét SV5T?",
            "Em học chuyên ngữ thì điều kiện chứng chỉ và điểm ngoại ngữ được áp dụng ra sao?",
            "Đối với người học chuyên ngành Ngoại ngữ, quy định xét ngoại ngữ 2 như thế nào?",
        ),
    },
    {
        "position": 43,
        "original": "Điểm trung bình ngoại ngữ 3.2 tính từ khi nào?",
        "paraphrases": (
            "Mốc bắt đầu tính điểm trung bình ngoại ngữ 3.2 là học kỳ nào?",
            "Điểm ngoại ngữ để xét SV5T lấy riêng năm xét hay tính từ năm nhất?",
            "Khi xét mức 3.2 điểm ngoại ngữ thì lấy các học phần trong khoảng thời gian nào?",
        ),
    },
    {
        "position": 44,
        "original": "Về kỹ năng, cần đạt gì?",
        "paraphrases": (
            "Phần kỹ năng của tiêu chí Hội nhập tốt yêu cầu những gì?",
            "Muốn đủ tiêu chuẩn kỹ năng khi xét SV5T thì em cần hoạt động hoặc chứng nhận nào?",
            "Các điều kiện được chấp nhận cho mục kỹ năng trong hồ sơ sinh viên 5 tốt là gì?",
        ),
    },
    {
        "position": 45,
        "original": 'Mình có được giấy khen "Cán bộ Đoàn tiêu biểu", "Cán bộ Hội tiêu biểu", "Đoàn viên tiêu biểu" thì có được xét mục "Về kỹ năng" trong tiêu chuẩn Hội nhập tốt không?',
        "paraphrases": (
            "Giấy khen Cán bộ Đoàn tiêu biểu có dùng làm minh chứng kỹ năng của SV5T được không?",
            "Em được khen Cán bộ Hội tiêu biểu hoặc Đoàn viên tiêu biểu thì có đạt mục kỹ năng không?",
            "Các danh hiệu cán bộ Đoàn, cán bộ Hội, Đoàn viên tiêu biểu có được chấp nhận ở phần kỹ năng của Hội nhập tốt không?",
        ),
    },
    {
        "position": 46,
        "original": 'Tôi có giấy khen của lớp/Liên Chi hội về việc "Đã có thành tích xuất sắc trong công tác Đoàn - Hội và phong trào thanh niên, sinh viên" thì có áp dụng để xét cho cá nhân tôi được không?',
        "paraphrases": (
            "Giấy khen thành tích công tác Đoàn Hội đứng tên tập thể lớp có dùng xét SV5T cho riêng em được không?",
            "Liên Chi hội được khen thưởng xuất sắc thì thành viên có lấy giấy khen tập thể đó làm minh chứng cá nhân không?",
            "Em muốn dùng giấy khen công tác Đoàn Hội của lớp hoặc Liên Chi hội cho hồ sơ cá nhân, có hợp lệ không?",
        ),
    },
    {
        "position": 47,
        "original": "Tôi tham gia Câu lạc bộ – Đội – Nhóm về kỹ năng ở cấp nào thì mới được xét danh hiệu cấp Trường??",
        "paraphrases": (
            "CLB kỹ năng phải thuộc cấp nào mới được tính khi xét SV5T cấp trường?",
            "Em tham gia đội nhóm kỹ năng cấp khoa thì có đủ yêu cầu xét danh hiệu cấp trường không?",
            "Cấp tổ chức tối thiểu của câu lạc bộ, đội, nhóm kỹ năng để làm minh chứng SV5T cấp Trường là gì?",
        ),
    },
    {
        "position": 48,
        "original": "Về hoạt động hội nhập, cần đạt gì?",
        "paraphrases": (
            "Những hoạt động nào giúp đáp ứng mục hoạt động hội nhập của SV5T?",
            "Phần hoạt động hội nhập yêu cầu tham gia giao lưu hay chương trình gì?",
            "Để đạt nội dung hoạt động hội nhập, sinh viên cần đáp ứng các lựa chọn nào?",
        ),
    },
    {
        "position": 49,
        "original": 'Sinh viên khối ngành kỹ thuật có được hạ điểm khi xét "Sinh viên 5 tốt" tiêu biểu không?',
        "paraphrases": (
            "Xét SV5T tiêu biểu thì sinh viên kỹ thuật có được áp dụng GPA thấp hơn không?",
            "Em học ngành kỹ thuật, mức điểm học tập để xét sinh viên 5 tốt tiêu biểu có được giảm không?",
            "Danh hiệu SV5T tiêu biểu có ngưỡng điểm trung bình riêng cho khối kỹ thuật không?",
        ),
    },
]

def get_eval_set(include_original: bool = False) -> list[tuple[str, int]]:
    """Lấy 147 paraphrase; thêm câu gốc thành 196 mẫu nếu được yêu cầu.

    Nên đánh giá paraphrase riêng để đo khả năng tìm câu hỏi cùng nghĩa,
    tránh tăng điểm do truy vấn giống nguyên văn câu hỏi đã được embedding.
    """
    samples = []
    for case in FAQ_TEST_CASES:
        if include_original:
            samples.append((case["original"], case["position"]))
        samples.extend((query, case["position"]) for query in case["paraphrases"])
    return samples


eval_set = get_eval_set()


def print_testset() -> None:
    """In từng câu gốc, sau đó là 3 paraphrase cùng position đúng."""
    for case in FAQ_TEST_CASES:
        position = case["position"]
        print(f"[position={position}] Câu gốc: {case['original']}")
        for number, query in enumerate(case["paraphrases"], start=1):
            print(f"  Paraphrase {number}: {query} -> position={position}")
        print()


def evaluate_search(
    search_fn: Callable[[str, int], Iterable[int]],
    k: int = 3,
    samples: Iterable[tuple[str, int]] | None = None,
) -> dict:
    """Chấm retrieval bằng hàm search lấy từ pipeline.

    ``search_fn(query, k)`` phải trả về các position kiểu int, theo thứ tự
    phù hợp giảm dần. Nếu pipeline trả về chunk, bọc hàm để lấy
    ``chunk["metadata"]["position"]`` (xem ví dụ trong pipeline.ipynb).
    Hàm search cần dùng cùng bước chuẩn hóa query với pipeline thực tế.

    Trả về top1_accuracy, hit_rate_at_k và mrr_at_k trong [0, 1], kèm
    details cho từng query. MRR@k là trung bình nghịch đảo hạng của kết quả
    đúng đầu tiên trong top-k; không tìm thấy thì đóng góp 0.
    Mỗi query chỉ được tính đúng khi kết quả khớp position gốc của FAQ.
    """
    if isinstance(k, bool) or not isinstance(k, int) or k < 1:
        raise ValueError("k phải là số nguyên dương")

    cases = list(eval_set if samples is None else samples)
    if not cases:
        raise ValueError("Bộ test không được rỗng")

    details = []
    for query, expected_position in cases:
        positions = list(search_fn(query, k))[:k]
        rank = next(
            (
                index
                for index, position in enumerate(positions, start=1)
                if position == expected_position
            ),
            None,
        )
        details.append(
            {
                "query": query,
                "expected_position": expected_position,
                "retrieved_positions": positions,
                "rank": rank,
                "top1_correct": rank == 1,
                "hit_at_k": rank is not None,
            }
        )

    total = len(details)
    return {
        "total_queries": total,
        "k": k,
        "top1_accuracy": sum(row["top1_correct"] for row in details) / total,
        "hit_rate_at_k": sum(row["hit_at_k"] for row in details) / total,
        "mrr_at_k": sum(1 / row["rank"] for row in details if row["rank"] is not None) / total,
        "details": details,
    }


if __name__ == "__main__":
    print_testset()
