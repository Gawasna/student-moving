import React from 'react';
import { Heading, Text, Stack, Collapse } from '@/design-system';
import styles from '../PricingPage.module.css';

export const PricingFAQ: React.FC = () => {
  const faqItems = [
    {
      key: '1',
      label: 'Mức giá trên website có phải là giá thanh toán cuối cùng không?',
      children: (
        <Text variant="secondary" className={styles.faqAnswerText}>
          Không. Mức hiển thị trên website mang tính chất tham khảo giúp bạn dễ dàng dự toán ngân sách. Chi phí chính xác được nhân viên gọi điện xác thực cụ thể theo cự ly và danh sách đồ bạn cần chuyển.
        </Text>
      ),
    },
    {
      key: '2',
      label: 'Khi nào tôi biết chính xác số tiền cần thanh toán?',
      children: (
        <Text variant="secondary" className={styles.faqAnswerText}>
          Sau khi bạn gửi form đăng ký, nhân viên sẽ liên hệ lại trong vòng 15 – 30 phút để kiểm tra lại thông tin hai đầu, chốt khung giờ và báo giá trọn gói minh bạch trước khi điều phối xe.
        </Text>
      ),
    },
    {
      key: '3',
      label: 'Có phụ phí khiêng vác lên tầng lầu thang bộ không?',
      children: (
        <Text variant="secondary" className={styles.faqAnswerText}>
          Việc bốc xếp tại tầng trệt hoặc tòa nhà có thang máy được hỗ trợ theo tiêu chuẩn. Đối với phòng trọ từ tầng 3 trở lên thang bộ hẹp, chi phí hỗ trợ công bốc vác sẽ được trao đổi và thống nhất rõ ràng từ trước.
        </Text>
      ),
    },
    {
      key: '4',
      label: 'Tôi có thể thanh toán trực tiếp bằng thẻ hoặc ví điện tử trên website không?',
      children: (
        <Text variant="secondary" className={styles.faqAnswerText}>
          Không. Website hiện tại đóng vai trò tra cứu thông tin và tiếp nhận đơn; không tích hợp cổng thanh toán trực tuyến. Bạn chỉ thực hiện thanh toán trực tiếp cho nhân viên sau khi đã kiểm tra đủ 100% đồ đạc và ký nhận nghiệm thu tại phòng mới.
        </Text>
      ),
    },
    {
      key: '5',
      label: 'Nếu đồ đạc thực tế ít hơn lúc đăng ký thì chi phí có được giảm không?',
      children: (
        <Text variant="secondary" className={styles.faqAnswerText}>
          Có. Khi nhân viên đến điểm đón và cùng bạn lập danh mục kiểm kê, nếu khối lượng đồ giảm đáng kể so với đăng ký ban đầu, nhân viên sẽ điều chỉnh mức chi phí tương ứng và ghi rõ vào hồ sơ điện tử tại chỗ.
        </Text>
      ),
    },
  ];

  return (
    <section
      id="pricing-faq"
      aria-labelledby="pricing-faq-heading"
      className={styles.sectionScrollTarget}
    >
      <Stack gap="xs">
        <Heading level={2} id="pricing-faq-heading" className={styles.sectionHeading}>
          Câu Hỏi Thường Gặp Về Chi Phí
        </Heading>
        <Text variant="secondary" className={styles.sectionLeadText}>
          Giải đáp các thắc mắc chi tiết của sinh viên về cách tính toán cước phí và hình thức nghiệm thu.
        </Text>
      </Stack>

      <div className={styles.faqListWrapper}>
        <Collapse items={faqItems} defaultActiveKey={['1']} />
      </div>
    </section>
  );
};
