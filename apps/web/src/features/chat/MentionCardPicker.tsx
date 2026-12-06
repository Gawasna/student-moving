import React from 'react';
import { List, Modal, Tag } from 'antd';
import { Paperclip } from 'lucide-react';
import { ChatRefType } from '@student-moving/shared';
import { Button } from '@/design-system';

export interface MentionableItem {
  refType: ChatRefType;
  refId: string;
  title: string;
  subtitle: string;
  status: string;
}

interface MentionCardPickerProps {
  open: boolean;
  items: MentionableItem[];
  onSelect: (item: MentionableItem) => void;
  onClose: () => void;
}

export const MentionCardPicker: React.FC<MentionCardPickerProps> = ({
  open,
  items,
  onSelect,
  onClose,
}) => {
  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Paperclip size={16} /> Đính kèm Booking / Job vào tin nhắn
        </span>
      }
      width={460}
    >
      <List
        dataSource={items}
        locale={{ emptyText: 'Chưa có Booking hoặc Job nào khả dụng để đính kèm.' }}
        renderItem={(item) => (
          <List.Item
            actions={[
              <Button
                key="pick"
                size="small"
                variant="secondary"
                onClick={() => {
                  onSelect(item);
                  onClose();
                }}
              >
                Chọn
              </Button>,
            ]}
          >
            <List.Item.Meta
              title={
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Tag color={item.refType === ChatRefType.BOOKING ? 'geekblue' : 'cyan'}>
                    {item.refType}
                  </Tag>
                  {item.title}
                </span>
              }
              description={item.subtitle}
            />
          </List.Item>
        )}
      />
    </Modal>
  );
};
